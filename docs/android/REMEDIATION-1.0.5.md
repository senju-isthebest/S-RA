# SORA Android v1.0.5 — Post-Account-Picker Sign-In Fix and Firebase SHA-1 Prerequisite

Status date: **2026-12-25**

This report records the **v1.0.5 (`versionCode` 6)** follow-up for the Sign-In
flow after v1.0.4 restored the Google account picker. The application ID remains
`com.aistudio.sora.kxmzqr`, the existing release signing identity is unchanged,
and the v1.0.2/v1.0.3/v1.0.4 artifacts were not modified or replaced.

## 1. Symptom

On the published v1.0.4 APK, `default_web_client_id` is present, so the Google
account picker opens. After choosing a Google account, the picker closes but
the app remains on the sign-in screen instead of entering the app.

## 2. Investigation

### 2.1 Release signing certificate does not match the supplied Firebase config

The published v1.0.3/v1.0.4 APK and the local release keystore use the same
existing release certificate:

- DN: `CN=SORA Release, OU=SORA Mobile, O=SORA, C=US`
- RSA 2048-bit
- Certificate SHA-256:
  `AE:A4:47:B2:1F:D9:2A:E8:96:F0:91:FB:65:C8:C6:36:D0:4D:20:B7:67:0D:B2:16:16:F1:41:F4:73:E3:FA:7F`
- Certificate SHA-1:
  `5E:D2:92:F1:60:73:94:76:43:FC:37:90:DA:04:81:71:9D:DB:9A:05`

The supplied (gitignored) `app/google-services.json` contains package
`com.aistudio.sora.kxmzqr`, a Web OAuth client (`client_type: 3`), and one
Android OAuth client (`client_type: 1`). Its `android_info.certificate_hash`
does **not** match the release certificate SHA-1 above.

Firebase Google Sign-In requires the app's signing SHA-1 fingerprint to be
registered for the existing Firebase Android app. The account picker can still
open with the Web client ID while token issuance after account selection fails
when the Android OAuth client fingerprint does not match the distributed APK.
This part cannot be fixed in app source; it requires the owner to register the
public fingerprint in Firebase Console.

A reachability check using the app's public client configuration and a dummy
ID token returned `INVALID_IDP_RESPONSE` (token parse) rather than
`OPERATION_NOT_ALLOWED`, indicating the Google sign-in endpoint/API key for the
existing project is reachable. It did not validate a real account or token, and
it did not print the project IDs, client IDs, or API keys.

### 2.2 App-side gaps that hid or sustained the failure

- `SoraApp` passed an empty `onAuthSuccess = {}` to `AuthScreen`. After
  `signInWithCredential` succeeded, the sign-in screen kept its loading state
  cleared but the UI switched only through the asynchronous
  `authStateFlow` listener.
- `AuthScreen` launched `attemptAutoSignIn` immediately, which called
  Credential Manager again and silently ignored all errors
  (`onUnauthenticated = {}`). This could compete with the explicit button flow
  and gave no visible feedback when it failed.
- `onGoogleSignInClicked` reported every non-cancellation failure as the
  generic `"Sign in failed"`, hiding whether the error came from Credential
  Manager, Google token parsing, or Firebase Authentication.

## 3. Changes

- `SoraApp` now owns the signed-in user with a Compose `DisposableEffect`
  `FirebaseAuth.AuthStateListener`, and `AuthScreen.onAuthSuccess` immediately
  assigns `currentUser = Firebase.auth.currentUser`. A successful Firebase
  sign-in therefore transitions to the authenticated UI without waiting for a
  separate flow emission.
- Removed the automatic Credential Manager request on sign-in screen entry.
  The explicit "Sign in with Google" button remains the single interactive
  flow, and `authStateFlow` was removed as dead code.
- Added specific error handling and user-visible messages for:
  - `GetCredentialProviderConfigurationException` (Play services/provider
    configuration unavailable)
  - Other `GetCredentialException` types (token/provider failure with the
    error type shown)
  - `GoogleIdTokenParsingException`
  - `FirebaseAuthException` mapped by `errorCode` (`ERROR_OPERATION_NOT_ALLOWED`,
    `ERROR_NETWORK_REQUEST_FAILED`, `ERROR_INVALID_CREDENTIAL`,
    `ERROR_INVALID_IDP_RESPONSE`, `ERROR_INVALID_PROVIDER_ID`,
    `ERROR_API_NOT_AVAILABLE`, `ERROR_APP_NOT_AUTHORIZED`, fallback generic)
  - Cancellation now displays a visible "cancelled or did not complete" message
    instead of silently resetting.
- Added English and Arabic strings for the new error messages and one unit test
  for `firebaseAuthErrorRes` mapping.

## 4. Verification performed

- `:app:testDebugUnitTest`: **65 tests, 12 suites, 0 failures/errors/skipped**
- `:app:lintRelease`: **0 errors**, 157 non-blocking warnings
- `:app:verifyReleaseGoogleServicesResources`, `:app:assembleRelease`,
  `:app:bundleRelease`: passed
- OSV `querybatch`: **0 findings** for 184 `releaseRuntimeClasspath` and 230
  `debugUnitTestRuntimeClasspath` coordinates
- Package `com.aistudio.sora.kxmzqr`, version `1.0.5` (`versionCode` 6),
  `minSdk 24`, `targetSdk 36`, not debuggable, permissions unchanged
- `aapt2 dump resources` on the final signed APK: `string/default_web_client_id`
  present and non-empty (value redacted)
- Signing: APK Signature Scheme v2 verified, one signer, existing release DN and
  certificate SHA-256 above; `zipalign -c -v 4` passed; AAB `jarsigner -verify`
  reports `jar verified`

## 5. Release artifacts

| Asset | Size (bytes) | SHA-256 | Published URL |
| --- | ---: | --- | --- |
| `app-release.apk` | 7,082,760 | `E51A507D14798A42FF1C1E8DF5C0A7349E0D78F7501410D1AC8A565833CA0B3F` | `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.5/app-release.apk` |
| `app-release.aab` | 11,808,044 | `A12FCF858FD5C1B1A137EB4B50ADD8D4EEA23784CF7F819F1BE1C7E41F0AE13B` | `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.5/app-release.aab` |
| `SHA256SUMS.txt` | — | Checksums for both assets | `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.5/SHA256SUMS.txt` |

The published assets were downloaded again from GitHub and their SHA-256 hashes
and sizes matched the local build.

## 6. Required owner action for Google Sign-In

1. Open the existing Firebase project > **Project settings** > **Your apps** >
   Android app `com.aistudio.sora.kxmzqr`.
2. Under **SHA certificate fingerprints**, add:
   `5E:D2:92:F1:60:73:94:76:43:FC:37:90:DA:04:81:71:9D:DB:9A:05`.
3. Confirm **Authentication > Sign-in method > Google** is enabled.
4. Download the refreshed `google-services.json` and update the repository
   secret `SORA_ANDROID_GOOGLE_SERVICES_JSON` (never commit the file). Future
   release builds should use the refreshed config so CI and release checks
   match the app.
5. Install/update to v1.0.5 on the physical device and retry **Sign in with
   Google**. The app now shows the specific Credential Manager/Firebase error
   code if token issuance still fails.

The owner can retry on the already-published v1.0.4 APK after step 2 as well,
because that APK already contains `default_web_client_id`; v1.0.5 additionally
fixes the app-side state transition and error visibility.

## 7. Verification boundary

- The release-signing SHA-1 mismatch in the supplied config was verified by
  comparing a public certificate SHA-1 with the Android OAuth client hash from
  the gitignored config (no identifiers or secrets are recorded here).
- Adding the SHA-1 / refreshing the secret, interactive Google Sign-In,
  Firebase session persistence, live Firestore sync, and physical-device UI
  testing were not performed in this environment.
- Advanced Protection device policy behavior remains separate and unchanged;
  no bypass was attempted.
- No Google Developer Console / Limited Distribution registration was
  performed.
