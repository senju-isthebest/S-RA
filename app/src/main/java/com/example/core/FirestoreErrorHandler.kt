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

    val errorInfoJson = JSONObject().apply {
        put("errorCode", firestoreError?.code?.name ?: rootError::class.simpleName)
        put("operationType", operationType.value)
        put("path", path?.replace(Regex("(^|/)users/[^/]+")) { match ->
            "${match.groupValues[1]}users/{uid}"
        })
    }

    val jsonString = errorInfoJson.toString()
    Log.e("FirestoreError", "Firestore operation failed: $jsonString")
    return jsonString
}
