# SŌRA Android Release & Play Readiness Guide

This document summarizes the Android release configuration (Task 7) and the manual verification steps required prior to Google Play submission.

For the free, up-to-50-device **Android Developer Console Limited Distribution** workflow (package-name eligibility, package registration, device authorization, APK verification, and Play Protect/Advanced Protection troubleshooting), see [`docs/android/LIMITED-DISTRIBUTION.md`](android/LIMITED-DISTRIBUTION.md).

## Release Build Configuration (`app/build.gradle.kts`)

- **Application ID**: `com.aistudio.sora.kxmzqr`
- **Target / Min SDK**: `minSdk = 24`, `targetSdk = 36`, `compileSdk = 36.1`
- **R8 Code & Resource Shrinking**:
  - `isMinifyEnabled = true`
  - `isShrinkResources = true`
  - Configured with `proguard-android-optimize.txt` + `app/proguard-rules.pro`.
- **Signing Configuration**:
  - Uses existing AI Studio `signingConfigs.release` reading:
    - `KEYSTORE_PATH` (environment variable)
    - `STORE_PASSWORD` (environment variable)
    - `KEY_PASSWORD` (environment variable)
    - `keyAlias = "upload"`
  - Secrets are never committed to source control.

## ProGuard / R8 Rules (`app/proguard-rules.pro`)

- Retains `@Keep` Firestore data classes (`com.example.data.model.**`) and `@PropertyName` / `@DocumentId` fields for runtime serialization.
- Retains custom `SoraJson` AST classes and `EncryptedSecretBox` cipher paths.
- Retains `Firebase` AI/Auth/Firestore/AppCheck, `CredentialManager`, and Google Identity (`googleid`) classes.
- Strips debug/verbose `android.util.Log.d` and `Log.v` calls in release APKs/AABs while keeping `SourceFile` + `LineNumberTable` mapping metadata for Play Console crash symbolication.

## Google Play Policy Checklist

- **Permissions (`AndroidManifest.xml`)**:
  - Declares only `android.permission.INTERNET` (install-time).
  - Zero broad storage permissions (`READ_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`); all media/document selection uses `ActivityResultContracts.PickVisualMedia` and `OpenDocument`.
- **Account Deletion**:
  - Users can delete both their Firebase Authentication account and all nested Firestore subcollections (`books`, `pages`, `chapters`, `glossary`, `notes`, `questions`, `flashcards`, `exams`, `plannerTasks`, `focusSessions`, `tutorMessages`, `citations`, `preferences`, `profile`) directly in-app via **Account & Security → Delete Account & Cloud Data**, with re-authentication prompt handling when required by Firebase Auth.
- **Data Portability**:
  - Users can export their full workspace as non-secret JSON via `ExportManager.shareJsonExport`.

## Firebase Google Services (required for Release)

Release builds **must not** be produced without Firebase configuration. Missing config breaks Google Sign-In because the Google Services Gradle plugin generates `default_web_client_id`.

- **Required file (local only, gitignored):** `app/google-services.json`
- **Required package name in JSON:** `com.aistudio.sora.kxmzqr`
- **Required OAuth client:** Web OAuth client (`client_type: 3`) so `default_web_client_id` is generated.
- **Fail-closed build guard:** `app/build.gradle.kts` fails Release task requests when `app/google-services.json` is missing and verifies generated `default_web_client_id` after `processReleaseGoogleServices`.
- **Do not disable the guard** (`googleServices.missing.passthrough` must not be re-enabled).

### GitHub Actions secret (manual repo configuration)

Configure this repository secret in **Settings > Secrets and variables > Actions**:

- **Secret name:** `SORA_ANDROID_GOOGLE_SERVICES_JSON`
- **Secret value:** the full contents of the Firebase Android `app/google-services.json` for package `com.aistudio.sora.kxmzqr` (JSON). Do **not** paste it into issues/chat/logs and do **not** commit the file.

CI writes the secret to `app/google-services.json` only for the Android job, validates package/OAuth client type 3, runs `:app:processReleaseGoogleServices :app:verifyReleaseGoogleServicesResources`, and deletes the file with `if: always()` cleanup.

### Local Release build (signed, existing upload key)

Provide the existing release signing environment variables and the local gitignored `app/google-services.json`:

```bash
export KEYSTORE_PATH=/path/to/existing-upload-keystore.jks
export STORE_PASSWORD=***
export KEY_PASSWORD=***

gradle :app:verifyReleaseGoogleServicesResources :app:bundleRelease --no-daemon
# or
gradle :app:verifyReleaseGoogleServicesResources :app:assembleRelease --no-daemon
```

The build fails if `app/google-services.json` is missing/invalid, package mismatches, Web OAuth client is missing, or generated `default_web_client_id` is absent.

## v1.0.2 Android Release Status

- **Version:** `versionName = "1.0.2"`, `versionCode = 3` in `app/build.gradle.kts` (upgraded from v1.0.1 / code 2). The v1.0.1 tag, release, and APK remain untouched.
- **Source parity with v1.0.2 (`main`):** Android shares no code with the Web or Windows clients, so the stale-badge fix in those clients did not apply directly. Android never persisted a cached `SyncStatus` (state is derived from the on-disk queue), so the stale cached `ERROR` bug was not present. The applicable parity change is in `CloudSyncManager`: quarantined corrupt queues now persist a sticky `ERROR` warning in `filesDir/sync/sticky_error_<uid>.json` that survives restarts and successful flushes, while transient failures still clear to `SYNCED` on recovery and an empty recovered queue restarts as `IDLE`.
- **Tests:** `gradle :app:testDebugUnitTest` covers the new sticky-quarantine restart/sync test and transient-failure recovery test alongside the existing sync, conflict, privacy, and exam-queue tests.
- **Build/sign:** Signed with the existing AI Studio `release` signing configuration (`upload` key alias) after `:app:verifyReleaseGoogleServicesResources`, via `:app:assembleRelease`; the signed APK is attached to the v1.0.2 GitHub release as `app-release.apk`.
- **Verification boundary:** No physical Android device or emulator UI test was performed for v1.0.2. Real-device install, Google Sign-In, live Firestore sync, and R8 runtime checks remain the owner's manual verification.

## Remaining Manual Hardware Verification

1. Install `:app:assembleRelease` APK on a physical Android device or Play Internal Testing track and verify R8 startup, Firestore real-time listeners, and JSON serialization.
2. Verify Google Sign-In + live Firestore sync across two devices and confirm Account Deletion prompts recent re-login cleanly.
3. Verify local Ollama (`http://<LAN-IP>:11434` / `http://10.0.2.2:11434`) connectivity, streaming tutor responses, and multimodal Vision/OCR page capture.
4. Inspect Arabic (`ar`) RTL layout rendering on all screens (`HomeDashboardScreen`, `BookWorkspaceScreen`, `ExamsPracticeScreen`, `SyncCenterDialog`, `AccountSecuritySheet`).
