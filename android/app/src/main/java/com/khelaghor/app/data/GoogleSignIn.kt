package com.khelaghor.app.data

import android.content.Context
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import com.khelaghor.app.BuildConfig

class GoogleSignIn(private val context: Context) {
    suspend fun getIdToken(nonce: String): String {
        val serverClientId = BuildConfig.GOOGLE_SERVER_CLIENT_ID
        require(serverClientId.isNotBlank()) { "Google sign-in is not configured. Add KHELAGHOR_GOOGLE_SERVER_CLIENT_ID to Gradle properties." }
        val credentialManager = CredentialManager.create(context)
        val option = GetGoogleIdOption.Builder()
            .setNonce(nonce)
            .setServerClientId(serverClientId)
            .setFilterByAuthorizedAccounts(false)
            .setAutoSelectEnabled(false)
            .build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
        val response = try {
            credentialManager.getCredential(context, request)
        } catch (_: NoCredentialException) {
            val fallbackOption = GetSignInWithGoogleOption.Builder(serverClientId)
                .setNonce(nonce)
                .build()
            val fallbackRequest = GetCredentialRequest.Builder().addCredentialOption(fallbackOption).build()
            credentialManager.getCredential(context, fallbackRequest)
        }
        val credential = response.credential
        if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            throw IllegalStateException("Unexpected Google credential type")
        }
        return try {
            GoogleIdTokenCredential.createFrom(credential.data).idToken
        } catch (error: GoogleIdTokenParsingException) {
            throw IllegalStateException("Google sign-in credential could not be read", error)
        }
    }
}
