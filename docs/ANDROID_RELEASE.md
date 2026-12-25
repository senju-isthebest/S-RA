# SŌRA Android Release & Play Readiness Guide

This document summarizes the Android release configuration (Task 7) and the manual verification steps required prior to Google Play submission.

For the free, up-to-50-device **Android Developer Console Limited Distribution** workflow (package-name eligibility, package registration, device authorization, APK verification, and Play Protect/Advanced Protection troubleshooting), see [`docs/android/LIMITED-DISTRIBUTION.md`](android/LIMITED-DISTRIBUTION.md).

For the system-by-system v1.0.3 remediation record, exact test/build evidence, artifact hashes, and remaining blockers, see [`docs/android/REMEDIATION-1.0.3.md`](android/REMEDIATION-1.0.3.md). For the v1.0.4 Google Sign-In resource-shrinking fix, see [`docs/android/REMEDIATION-1.0.4.md`](android/REMEDIATION-1.0.4.md).

## Release Build Configuration (`app/build.gradle.kts`)

- **Application ID**: `com.aistudio.sora.kxmzqr` (unchanged)
- **Version**: `versionName = "1.0.4"`, `versionCode = 5` (official GitHub and website release)
- **Target / Min SDK**: `minSdk = 24`, `targetSdk = 36`, `compileSdk = 36.1` (minor API level 1)
- **API compatibility**: core library desugaring is enabled with
  `com.android.tools:desugar_jdk_libs:2.1.5`; `SecurityManager` uses the
  pure-Kotlin `Base64Codec.decode()` fallback instead of `java.util.Base64`.
- **Dependency security pins**: direct `com.google.guava:guava:33.7.2-android`
  (conflict resolution over gRPC/Firestore's transitive `33.6.0-android`, fixing
  `GHSA-xxph-c9ww-hj94` / `CVE-2026-102554`) and test-only
  `org.bouncycastle:bcprov-jdk18on:1.85` (not packaged in release APK/AAB).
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
- Warning/error logs remain available for diagnostics but are sanitized to omit UID, email, tenant/provider metadata, user file names, raw exception messages, UIDs embedded in sync file names, and raw Firestore paths. Firestore diagnostics contain only error class, error code, operation type, and a redacted path shape.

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

## Official Release: v1.0.4 (`versionCode` 5)

**Status:** published on 2026-12-25 as the official GitHub release
[`v1.0.4`](https://github.com/senju-isthebest/S-RA/releases/tag/v1.0.4) and
deployed to the official SŌRA website (`https://sorahub.pages.dev/`). The
production `/releases/latest.json` advertises Android **1.0.4**, and the
published APK/AAB were downloaded and hash-verified. v1.0.3 and v1.0.2 remain
available as older releases. No Google Developer Console / Limited Distribution
registration was performed.

- **Fix:** `AuthHelper` resolves `default_web_client_id` via
  `Resources.getIdentifier()`, so Release resource shrinking removed the
  generated string from the v1.0.3 APK even though the pre-shrink build verifier
  passed. v1.0.4 adds `app/src/main/res/raw/keep.xml` with
  `tools:keep="@string/default_web_client_id"`. `aapt2 dump resources` on the
  packaged release APK confirms `string/default_web_client_id` is present and
  non-empty.
- **Regression:** v1.0.3 Google Sign-In showed "Google Sign-In configuration
  missing: default_web_client_id not found". v1.0.3 remains published unchanged;
  users should install/update to v1.0.4 (same signing key, `versionCode` 5).
- **Automated results:** `:app:testDebugUnitTest` passed **64 tests / 11
  suites / 0 failures/errors/skipped**; `:app:lintRelease` passed with **0
  errors** and 157 non-blocking warnings; `:app:verifyReleaseGoogleServicesResources`,
  `:app:assembleRelease`, and `:app:bundleRelease` passed.
- **Signing:** existing release identity preserved —
  DN `CN=SORA Release, OU=SORA Mobile, O=SORA, C=US`, RSA 2048-bit,
  certificate SHA-256
  `aea447b21fd92ae896f091fb65c8c636d04d20b7670db21616f141f473e3fa7f`,
  APK Signature Scheme v2 verified; zipalign passed; AAB signer verified with
  the same certificate.
- **APK:** `app/build/outputs/apk/release/app-release.apk`
  — **7,077,904 bytes**,
  SHA-256 `280454AAC6AFEF6570AD27AD89D10F74A68CF642F0F152EDE3444A71C08910D0`;
  published at
  `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.4/app-release.apk`.
- **AAB:** `app/build/outputs/bundle/release/app-release.aab`
  — **11,811,366 bytes**,
  SHA-256 `B3ABCF12555B909CBF5750493A1810282A3CC887235C291CD0C2283DFAA36CBC`;
  published at
  `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.4/app-release.aab`.
- **Dependency scan:** OSV returned **0 findings** for 184 resolved
  `releaseRuntimeClasspath` coordinates and 230 resolved
  `debugUnitTestRuntimeClasspath` coordinates.
- **Publication state:** v1.0.4 is published on GitHub and served by the SŌRA
  website; v1.0.3/v1.0.2 remain available as older releases. Google Limited
  Distribution eligibility/registration remains unconfirmed and unperformed.

### Previous Release: v1.0.3 (`versionCode` 4, superseded)

Published on 2026-12-23. It contained the v1.0.3 security/compatibility
remediation but was **broken for Google Sign-In** because release resource
shrinking stripped `default_web_client_id`; see `REMEDIATION-1.0.4.md`. The
v1.0.3 GitHub assets remain untouched. Its APK was 7,077,776 bytes,
SHA-256 `C9C62DAA171095EFA152034D46B967210854CC1AE09F024D9A8A0FBE3D93ED38`.

## Published v1.0.2 Android Release Status (historical, unchanged)

- **Version:** `versionName = "1.0.2"`, `versionCode = 3` in `app/build.gradle.kts` (upgraded from v1.0.1 / code 2). The v1.0.1 tag, release, and APK remain untouched.
- **Source parity with v1.0.2 (`main`):** Android shares no code with the Web or Windows clients, so the stale-badge fix in those clients did not apply directly. Android never persisted a cached `SyncStatus` (state is derived from the on-disk queue), so the stale cached `ERROR` bug was not present. The applicable parity change is in `CloudSyncManager`: quarantined corrupt queues now persist a sticky `ERROR` warning in `filesDir/sync/sticky_error_<uid>.json` that survives restarts and successful flushes, while transient failures still clear to `SYNCED` on recovery and an empty recovered queue restarts as `IDLE`.
- **Tests:** `gradle :app:testDebugUnitTest` covers the new sticky-quarantine restart/sync test and transient-failure recovery test alongside the existing sync, conflict, privacy, and exam-queue tests.
- **Build/sign:** Signed with the existing AI Studio `release` signing configuration (`upload` key alias) after `:app:verifyReleaseGoogleServicesResources`, via `:app:assembleRelease`; the signed APK is attached to the v1.0.2 GitHub release as `app-release.apk`.
- **Verification boundary:** No physical Android device or emulator UI test was performed for v1.0.2. Real-device install, Google Sign-In, live Firestore sync, and R8 runtime checks remain the owner's manual verification.

## Remaining Manual Hardware Verification

1. Install the v1.0.4 `:app:assembleRelease` APK on physical Android 7.0/7.1
   (API 24/25 if available), Android 8+, and a current-Android device/emulator;
   verify desugared startup, R8 behavior, Firestore listeners, and JSON
   serialization. No real-device test was performed for v1.0.3/v1.0.4.
2. Verify Google Sign-In on a physical device in v1.0.4 (the packaged
   `default_web_client_id` resource is now present; the interactive flow itself
   still requires device verification), including the "no Google account on
   device" path, live Firestore sync, offline queue persistence/recovery, and
   account deletion requiring recent re-authentication.
3. Verify local Ollama (`http://<LAN-IP>:11434` / `http://10.0.2.2:11434`)
   connectivity, streaming tutor responses, and Vision/OCR page capture, plus
   App Check behavior with Firebase Console enforcement.
4. Inspect Arabic (`ar`) RTL layout rendering on all screens
   (`HomeDashboardScreen`, `BookWorkspaceScreen`, `ExamsPracticeScreen`,
   `SyncCenterDialog`, `AccountSecuritySheet`).
5. Confirm the deployed Firestore rules match `firestore.rules` and review
   whether `com.aistudio.sora.kxmzqr` is eligible for Limited Distribution
   before registering or publishing the RC. Do not change the application ID or
   signing key to work around eligibility.
