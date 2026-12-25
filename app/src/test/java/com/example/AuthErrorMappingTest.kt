package com.example

import com.example.core.firebaseAuthErrorRes
import org.junit.Assert.assertEquals
import org.junit.Test

class AuthErrorMappingTest {

    @Test
    fun `Firebase Auth failures map to actionable sign-in messages`() {
        assertEquals(R.string.auth_err_provider_disabled, firebaseAuthErrorRes("ERROR_OPERATION_NOT_ALLOWED"))
        assertEquals(R.string.auth_err_network, firebaseAuthErrorRes("ERROR_NETWORK_REQUEST_FAILED"))
        assertEquals(R.string.auth_err_invalid_credential, firebaseAuthErrorRes("ERROR_INVALID_CREDENTIAL"))
        assertEquals(R.string.auth_err_invalid_credential, firebaseAuthErrorRes("ERROR_INVALID_IDP_RESPONSE"))
        assertEquals(R.string.auth_err_invalid_credential, firebaseAuthErrorRes("ERROR_INVALID_PROVIDER_ID"))
        assertEquals(R.string.auth_err_play_services, firebaseAuthErrorRes("ERROR_API_NOT_AVAILABLE"))
        assertEquals(R.string.auth_err_play_services, firebaseAuthErrorRes("ERROR_APP_NOT_AUTHORIZED"))
        assertEquals(R.string.auth_err_failed, firebaseAuthErrorRes("ERROR_UNEXPECTED"))
        assertEquals(R.string.auth_err_failed, firebaseAuthErrorRes(""))
    }
}
