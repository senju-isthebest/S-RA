package com.example.core

import android.content.Context
import android.util.Log
import androidx.annotation.StringRes
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.NoCredentialException
import com.example.R
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.Companion.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

private const val TAG = "Auth"

private fun configuredGoogleWebClientId(context: Context): String? {
    val resourceId = context.resources.getIdentifier(
        "default_web_client_id",
        "string",
        context.packageName
    )
    return resourceId.takeIf { it != 0 }
        ?.let { context.getString(it) }
        ?.takeIf { it.isNotBlank() }
}

@StringRes
internal fun firebaseAuthErrorRes(errorCode: String): Int = when (errorCode) {
    "ERROR_OPERATION_NOT_ALLOWED" -> R.string.auth_err_provider_disabled
    "ERROR_NETWORK_REQUEST_FAILED" -> R.string.auth_err_network
    "ERROR_INVALID_CREDENTIAL",
    "ERROR_INVALID_IDP_RESPONSE",
    "ERROR_INVALID_PROVIDER_ID" -> R.string.auth_err_invalid_credential
    "ERROR_API_NOT_AVAILABLE",
    "ERROR_APP_NOT_AUTHORIZED" -> R.string.auth_err_play_services
    else -> R.string.auth_err_failed
}

fun onGoogleSignInClicked(
    context: Context,
    credentialManager: CredentialManager,
    onAuthSuccess: () -> Unit,
    onAuthError: (String) -> Unit,
    scope: CoroutineScope,
    onAuthCancelled: () -> Unit = {}
) {
    val clientId = configuredGoogleWebClientId(context) ?: run {
        onAuthError(context.getString(R.string.auth_err_missing_client))
        return
    }
    val activity = context.findActivity()
    if (activity == null) {
        onAuthError(context.getString(R.string.auth_err_no_activity))
        return
    }
    val signInOption = GetSignInWithGoogleOption.Builder(serverClientId = clientId).build()
    val request = GetCredentialRequest.Builder()
        .addCredentialOption(signInOption)
        .build()

    scope.launch {
        try {
            val cred = credentialManager.getCredential(activity, request).credential
            if (cred is CustomCredential && cred.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val token = GoogleIdTokenCredential.createFrom(cred.data).idToken
                Firebase.auth.signInWithCredential(GoogleAuthProvider.getCredential(token, null)).await()
                onAuthSuccess()
            } else {
                onAuthError(context.getString(R.string.auth_err_unexpected_cred))
            }
        } catch (_: GetCredentialCancellationException) {
            Log.w(TAG, "Google Sign-In flow cancelled or dismissed.")
            onAuthCancelled()
        } catch (_: NoCredentialException) {
            Log.w(TAG, "Google Sign-In found no matching device credential.")
            onAuthError(context.getString(R.string.auth_err_no_credentials))
        } catch (_: GetCredentialProviderConfigurationException) {
            Log.e(TAG, "Google Sign-In provider configuration unavailable.")
            onAuthError(context.getString(R.string.auth_err_provider_config))
        } catch (e: GetCredentialException) {
            Log.e(TAG, "Google Sign-In credential error (${e.type}).")
            onAuthError(context.getString(R.string.auth_err_credential_failed, e.type))
        } catch (_: GoogleIdTokenParsingException) {
            Log.e(TAG, "Google Sign-In returned an unreadable ID token.")
            onAuthError(context.getString(R.string.auth_err_invalid_token))
        } catch (e: FirebaseAuthException) {
            Log.e(TAG, "Firebase Google Sign-In failed (${e.errorCode}).")
            onAuthError(
                if (e.errorCode.isBlank()) {
                    context.getString(R.string.auth_err_failed)
                } else {
                    context.getString(firebaseAuthErrorRes(e.errorCode), e.errorCode)
                }
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Google Sign-In failed (${e.javaClass.simpleName})")
            onAuthError(context.getString(R.string.auth_err_failed, e.javaClass.simpleName))
        }
    }
}

fun signOut(
    credentialManager: CredentialManager,
    scope: CoroutineScope,
    onSignOutComplete: () -> Unit = {}
) {
    scope.launch {
        withContext(NonCancellable) {
            try {
                credentialManager.clearCredentialState(ClearCredentialStateRequest())
            } catch (_: Exception) {
                Log.w(TAG, "Failed to clear credential state.")
            } finally {
                Firebase.auth.signOut()
                onSignOutComplete()
            }
        }
    }
}
