package com.example.core

import android.util.Log
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import org.json.JSONObject

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

enum class OperationType(val value: String) {
    CREATE("create"),
    UPDATE("update"),
    DELETE("delete"),
    LIST("list"),
    GET("get"),
    WRITE("write"),
}

/**
 * Builds a privacy-safe diagnostic for a Firestore failure.
 *
 * Production logs and returned diagnostics intentionally exclude UID, email, tenant ID,
 * provider metadata, raw exception messages and raw document paths. Only the operation
 * type, Firestore error code, root exception class and a redacted path shape are emitted.
 */
fun handleFirestoreError(
    exception: Throwable,
    operationType: OperationType,
    path: String?
): String {
    val causes = generateSequence(exception) { it.cause }
    val rootError = causes.firstOrNull { it is FirebaseFirestoreException }
        ?: causes.firstOrNull { it !is CancellationException }
        ?: exception

    val firestoreError = rootError as? FirebaseFirestoreException
    val diagnostic = JSONObject().apply {
        put("errorType", rootError.javaClass.simpleName)
        if (firestoreError != null) {
            put("code", firestoreError.code.name)
        }
        put("operationType", operationType.value)
        put("path", redactFirestorePath(path))
    }

    val jsonString = diagnostic.toString()
    Log.e("FirestoreError", "Firestore Error: $jsonString")
    return jsonString
}

private val SAFE_COLLECTION_SEGMENTS = setOf(
    "users",
    "subjects",
    "books",
    "chapters",
    "glossary",
    "pages",
    "questions",
    "flashcards",
    "exams",
    "notes",
    "plannerTasks",
    "focusSessions",
    "tutorMessages",
    "citations",
    "preferences"
)

internal fun redactFirestorePath(path: String?): String {
    if (path.isNullOrBlank()) return "(none)"
    return path.split('/')
        .filter { it.isNotEmpty() }
        .mapIndexed { index, segment ->
            // Firestore paths alternate collection/document segments. Keep only known
            // collection names in collection positions; redact every document id so an
            // unusually named id can never leak UID/email/tenant information.
            if (index % 2 == 0 && segment in SAFE_COLLECTION_SEGMENTS) segment else "{id}"
        }
        .joinToString("/")
}
