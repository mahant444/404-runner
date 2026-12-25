# 404 Runner APK — Native Google Sign-In Bridge

Why: the game loads from `file:///android_asset/` in a WebView. Firebase's
web popup/redirect handler (`runner-63155.firebaseapp.com/__/auth/handler`)
only accepts authorized web origins (localhost, runner-63155.firebaseapp.com,
runner-63155.web.app), so web sign-in from the APK dead-ends on
"The requested action is invalid." The game JS now routes APK sign-in to a
native bridge and exchanges the returned Google ID token with
`signInWithCredential` — no handler page, works from `file://`.

## Contract (already implemented in the game JS)

- JS → native: `window.AndroidAuth.signInWithGoogle()`
- Native → JS success: `window.__404AuthToken(idToken)`
- Native → JS failure/cancel: `window.__404AuthError(message)`

## MainActivity wiring (Kotlin, Credential Manager)

Dependencies (app/build.gradle):
`implementation "androidx.credentials:credentials:1.3.0"`,
`implementation "androidx.credentials:credentials-play-services-auth:1.3.0"`,
`implementation "com.google.android.libraries.identity.googleid:googleid:1.1.1"`

`WEB_CLIENT_ID` = the OAuth client with `client_type: 3` in
`google-services.json` for project runner-63155 (Firebase Console →
Project settings → Your apps → Android app / google-services.json).
The ID token audience must be this web client ID or Firebase rejects it
(`auth/invalid-credential`). Also register the APK signing SHA-1 in
Firebase Console → Project settings → Android app, then re-download
google-services.json.

```kotlin
class AuthBridge(private val activity: Activity, private val webView: WebView) {
    @JavascriptInterface
    fun signInWithGoogle() {
        activity.runOnUiThread {
            val option = GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setServerClientId(WEB_CLIENT_ID)
                .setAutoSelectEnabled(false)
                .build()
            val request = GetCredentialRequest.Builder()
                .addCredentialOption(option).build()
            val manager = CredentialManager.create(activity)
            activity.lifecycleScope.launch {
                try {
                    val result = manager.getCredential(activity, request)
                    val cred = result.credential
                    if (cred is CustomCredential &&
                        cred.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                        val idToken = GoogleIdTokenCredential.createFrom(cred.data).idToken
                        callJs("__404AuthToken", idToken)
                    } else callJs("__404AuthError", "Unexpected credential type")
                } catch (e: GetCredentialCancellationException) {
                    callJs("__404AuthError", "") // user cancelled
                } catch (e: Exception) {
                    callJs("__404AuthError", e.message ?: "Google sign-in failed")
                }
            }
        }
    }
    private fun callJs(fn: String, arg: String) {
        val quoted = JSONObject.quote(arg)
        activity.runOnUiThread {
            webView.evaluateJavascript("window.$fn && window.$fn($quoted)", null)
        }
    }
    companion object { const val WEB_CLIENT_ID = "PASTE_WEB_CLIENT_ID.apps.googleusercontent.com" }
}

// In onCreate, before loadUrl:
webView.settings.javaScriptEnabled = true
webView.settings.domStorageEnabled = true
webView.addJavascriptInterface(AuthBridge(this, webView), "AndroidAuth")
```

Deep-link alternative also supported by the JS: return to the game with
`#idToken=<google-id-token>` in the URL; the game consumes and strips it.

## Verify on device (deep test before publishing)
1. Fresh install → engine splash → loading → LOGIN gate.
2. Tap "Sign in with Google" → native Google account sheet (never a
   firebaseapp.com page, never "requested action is invalid").
3. Pick account → tutorial opens; kill + reopen app → gate passes
   automatically (persisted session).
4. Cancel the sheet → gate shows a retry message, no white page.
5. Airplane mode sign-in → clear error, retry works back online.
