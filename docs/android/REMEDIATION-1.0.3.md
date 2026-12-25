# SORA Android v1.0.3 Remediation and Release Report

> **Superseded by [v1.0.4](REMEDIATION-1.0.4.md) (2026-12-25):** the published
> v1.0.3 APK had `default_web_client_id` removed by release resource shrinking,
> breaking Google Sign-In. v1.0.4 retains that resource via `res/raw/keep.xml`.

Status date: **2026-12-23**

This report records the Android engineering remediation performed for the
**v1.0.3 (`versionCode` 4)** release. The application ID remains
`com.aistudio.sora.kxmzqr`, the existing release signing identity is unchanged,
and the v1.0.2 published artifact (7,011,566 bytes, SHA-256
`E149B9D353F90F7D21DBA9F1DB9BF74974CFCD41F9F36FA5635E12F42D98CEB7`) was not
modified, replaced, or re-uploaded.

**Release status:** signed APK and AAB were built, verified, and published on
2026-12-23 as the official GitHub release
[`v1.0.3`](https://github.com/senju-isthebest/S-RA/releases/tag/v1.0.3). The
official SŌRA website (`https://sorahub.pages.dev/`) advertises v1.0.3 and serves
its working APK download link; the published assets were downloaded and
hash-verified after publication. No Google Developer Console or Firebase Console
action was performed, and no real-device runtime test was possible in this
environment. See
[Remaining external blockers and manual verification](#remaining-external-blockers-and-manual-verification).

## 1. Source and configuration audit

The Android source, manifest, XML security/backup configuration, Gradle files,
ProGuard/R8 rules, Firestore rules, dependency graph, and release pipeline were
audited. Web and Windows sources were not changed.

Reviewed security baseline that remained intact:

- Source manifest declares only `android.permission.INTERNET`; no dangerous
  permissions were added.
- Cleartext traffic is disabled by default in `network_security_config.xml` and
  allowed only for `localhost`, `127.0.0.1`, and `10.0.2.2`.
- Cloud backup and device transfer continue to exclude DataStore preferences,
  `books`, `sync`, `exams`, and all shared preferences.
- `FileProvider` remains non-exported and scoped to cache exports and local
  books. Remote AI endpoints use `EndpointValidator` and disable redirects.
- App Check is configured in `MainActivity.onCreate` before Compose/ViewModel
  usage; release uses the reCAPTCHA provider and debug uses the debug provider
  only when `BuildConfig.DEBUG` is true.
- Release builds fail closed when `app/google-services.json` is missing or
  lacks the matching package/Web OAuth client, and the release build verifier
  checks generated `default_web_client_id`.
- R8 minification/resource shrinking remain enabled; release builds are not
  debuggable.

Verified changes made during remediation are listed by system below. No global
Lint baseline or broad suppression was added.

## 2. API compatibility (`minSdk 24`)

**Finding:** Release Lint reported 30 `NewApi` errors because `minSdk = 24`
referenced API 26 Java APIs (`java.time` in `StudyAnalyticsEngine.kt` and
`java.util.Base64` in `SecurityManager.kt`).

**Fix:**

- Enabled core library desugaring in `app/build.gradle.kts`
  (`isCoreLibraryDesugaringEnabled = true` and
  `coreLibraryDesugaring(libs.desugar.jdk.libs)`).
- Added `desugarJdkLibs = "2.1.5"` in `gradle/libs.versions.toml`.
- Removed the `java.util.Base64` fallback from `SecurityManager.kt` and added
  pure-Kotlin `Base64Codec.decode()` in
  `app/src/main/java/com/example/data/ai/Base64Codec.kt`. The decoder validates
  length, padding, and alphabet instead of returning partial data.

**Result:** `:app:lintRelease` reports **0 errors**. The 30 `NewApi` errors are
gone and `minSdk` remains 24.

**Boundary:** Lint/desugaring configuration and JVM/Robolectric tests pass, but
no physical API 24/25/26 device or emulator runtime test was performed. Do not
claim Android 7.x runtime validation without that device evidence.

## 3. Dependency and OSV vulnerability remediation

**Finding:** `firebase-bom:35.1.0` / `firebase-firestore:27.1.0` pulled
`io.grpc:grpc-*:1.84.0` and transitively selected
`com.google.guava:guava:33.6.0-android`, which is affected by
`GHSA-xxph-c9ww-hj94` / `CVE-2026-102554` (deserialization uncontrolled memory
allocation). OSV lists the fixed version as `33.7.2-android`.

**Fix:**

- Added `guava = "33.7.2-android"` and a direct
  `implementation(libs.guava)` in `app/build.gradle.kts` /
  `gradle/libs.versions.toml`.
- `dependencyInsight --configuration releaseRuntimeClasspath` confirms
  `33.7.2-android` is selected by conflict resolution over the transitive
  `33.6.0-android`; no duplicate module versions remain.
- Robolectric 4.16.1 transitively pulled `org.bouncycastle:bcprov-jdk18on:1.81`
  into the **unit-test runtime only** (5 OSV advisories). Pinned
  `bcprov-jdk18on:1.85` as `testImplementation`; it is not in the release graph
  or APK/AAB.

**Final OSV `querybatch` evidence (2026-12-23):**

| Resolved graph | Coordinates scanned | Findings |
| --- | ---: | ---: |
| `releaseRuntimeClasspath` | 184 | 0 |
| `debugUnitTestRuntimeClasspath` | 230 | 0 |

No module appeared with more than one resolved version in either graph.
`bcprov-jdk18on` is absent from `releaseRuntimeClasspath` (`dependencyInsight`
reports no matching dependency).

**Intentionally not changed:** Outdated-version Lint notices remain (23
`GradleDependency` and 11 `NewerVersionAvailable`/AGP notices). Upgrading AGP,
Compose BOM, Firebase BOM, lifecycle, navigation, DataStore, Credentials, Google
ID, or Kotlin was not required for these advisories and carries migration risk
outside this patch release. The OSV result is point-in-time evidence, not a
guarantee about future advisories.

## 4. Privacy and production logging

**Findings:**

- `FirestoreErrorHandler.kt` logged a JSON object containing UID, email,
  email-verification state, tenant ID, provider metadata, raw exception message,
  and raw path at `Log.e`.
- `AuthHelper.kt` logged raw exception messages.
- `DocumentProcessor.kt` logged local book IDs, user-derived file names, and raw
  exceptions.
- `CloudSyncManager.kt` logged raw exceptions and UID-bearing queue/error file
  names; a quarantine message included the UID-bearing file name.
- `SecurityManager.kt`, `AppCheckHelper.kt`, and `SoraViewModel.kt` logged raw
  throwables or exception messages.
- The release Google Services verifier logged the Firebase project ID.

**Fix:**

- `FirestoreErrorHandler.kt` now emits only `errorType`, optional Firestore
  `code`, `operationType`, and a redacted path shape. `redactFirestorePath()`
  keeps only allowlisted collection names in collection positions and replaces
  every document ID with `{id}`, including lowercase word-like IDs and unknown
  segments.
- `AuthHelper.kt`: added `NoCredentialException` handling, safe logs
  (class name only), and the new `auth_err_no_credentials` string in English and
  Arabic. Deleted exception messages are not logged.
- `AppCheckHelper.kt`: uses `R.string.recaptcha_site_key` directly instead of
  `getIdentifier`, uses non-blocking `SharedPreferences.apply()`, and logs only
  the exception class on failure.
- `SecurityManager.kt`, `DocumentProcessor.kt`, `CloudSyncManager.kt`,
  `SoraViewModel.kt`: production logs now contain only class names, operation
  metadata, Firestore error codes, or static messages. No file names, UIDs,
  throwable messages, or raw paths are logged. The sync quarantine message no
  longer contains the UID-bearing queue filename.
- `app/build.gradle.kts`: the release verifier log no longer prints the Firebase
  project ID.
- `app/proguard-rules.pro` remains unchanged: `Log.d`/`Log.v` are stripped while
  warning/error diagnostics and line-number mapping metadata remain. Final R8
  `mapping.txt` and `usage.txt` contain no `android.util.Log` references.

**Test evidence:** `RemediationRegressionTest` verifies Firestore diagnostics
redact throwable messages, email-like IDs, lowercase word-like document IDs, and
unknown collection names; it asserts none of those values appear in returned
diagnostics. Static review found no remaining `Log.*` call with a raw throwable
argument or user-derived identifier.

## 5. Firebase, Authentication, and App Check

- Audited `MainActivity.kt`, `AuthHelper.kt`, `AppCheckHelper.kt`, and the
  Google Services build guard. App Check initialization still runs before UI and
  ViewModel creation. Debug App Check tokens are only accepted from the launch
  `Intent` in debug builds and stored in shared preferences excluded from backup.
- The release guard still fails closed for missing/invalid `app/google-services.json`,
  requires the matching package client and a Web OAuth client (`client_type` 3),
  and verifies generated `default_web_client_id`.
- `:app:verifyReleaseGoogleServicesResources` passed for
  `com.aistudio.sora.kxmzqr` without printing private Firebase identifiers.
- The local `google-services.json` is gitignored and was removed from the
  working tree after verification; it is not committed. CI remains configured
  to use the encrypted repository secret.

**Boundary:** App Check enforcement for Firestore, Auth, and Firebase AI, the
deployed Firestore rules, live Google Sign-In, and account deletion in Firebase
Console/device runtime were not testable here and remain owner checks. The
release `AuthHelper` still uses `getIdentifier("default_web_client_id", ...)`
for the plugin-generated resource; this produces one non-blocking
`DiscouragedApi` Lint warning.

## 6. Android security and local data protection

- Manifest permission review: source declares only `INTERNET`; merged release
  permissions are `INTERNET`, `ACCESS_NETWORK_STATE`, `USE_BIOMETRIC`,
  `USE_FINGERPRINT`, `READ_GSERVICES` (library-contributed), and the app-scoped
  non-exported dynamic receiver permission. No storage, camera, microphone,
  contacts, location, SMS, accessibility, overlay, package-install, or
  device-admin permission was added.
- Removed the redundant `android:label` from the launcher activity in
  `AndroidManifest.xml`; it inherits the application label.
- `network_security_config.xml`, `backup_rules.xml`, `data_extraction_rules.xml`,
  `file_paths.xml`, and `FirestoreErrorHandler` deny/redact posture were
  re-audited and left intact.
- Tracked-source scan found no embedded Google API keys, private keys, client
  secrets, or signing passwords. Only required resource names/placeholders and
  the pre-existing debug keystore convention remain in source.
- Existing release signing configuration and alias were not modified. No
  keystore or release password value was printed, copied, or committed.

## 7. Data integrity and sync

- `CloudSyncManager.kt`: `saveQueueLocked()` now returns `Boolean`.
  `enqueueOrRun()` returns `Result.failure` and sets `SyncStatus.ERROR` when the
  queue cannot be persisted instead of claiming success; `flushPendingQueue()`
  also reports persistence failure. Writes use a temporary file and rename
  without pre-deleting the existing queue/sticky-error file, preserving the
  previous queue on failure. Stored `lastError` values now contain only safe
  error labels/codes.
- `DocumentProcessor.kt`: atomic write helpers no longer delete the destination
  before rename; added the 8 MB per-stream inflated-size guard in `tryInflate()`
  and guaranteed `Inflater.end()` in `finally`. Existing 50 MB ingestion and
  10 MB XML entry limits remain.
- Compatibility with v1.0.2 was preserved: legacy plaintext API-key decrypt
  behavior, local/cloud model schemas, queue JSON shape, and sticky-error
  behavior remain unchanged.

**Test evidence:** `RemediationRegressionTest` creates an unwritable sync
directory and verifies `enqueueOrRun` fails, reports an error state, and performs
zero remote pushes. The existing `CloudSyncManagerTest` suite continues to pass
quarantine/restart/conflict/recovery tests.

## 8. UI, lifecycle, and runtime safety

- Fixed the `learn_goal_hint` string format (`formatted="false"`) in English and
  Arabic and corrected `fullbook_partial` capitalization (including the
  ViewModel fallback) to clear Lint spelling/format findings without changing
  behavior.
- Added localized `auth_err_no_credentials` strings for the new Auth error path.
- Removed the redundant launcher label.
- Audited `SoraViewModel` job cancellation (`timerJob`, `fullBookAnalysisJob`,
  `activeAiJob`, `onCleared`), bitmap recycling, document renderer resource
  closing, and `collectAsStateWithLifecycle` usage; no additional runtime defect
  was verified beyond safe stream error logging.

**Boundary:** No Compose UI instrumentation, RTL screenshot, or physical-device
lifecycle test was run. Existing style/resource warnings remain (for example
`TypographyEllipsis`, `PluralsCandidate`, `UnusedResources`).

## 9. Gradle and release pipeline

Files changed: `app/build.gradle.kts`, `gradle/libs.versions.toml`,
`app/build.gradle.kts` release verifier log, and `app/build.gradle.kts`
version metadata.

- `versionCode` was bumped from 3 to **4**, and `versionName` from `1.0.2` to
  **`1.0.3`** for this new release. The v1.0.3 release was published on
  2026-12-23; v1.0.2 remains available as an older release.
- `compileSdk` remains 36 (minor API level 1), `targetSdk = 36`,
  `minSdk = 24`, application ID `com.aistudio.sora.kxmzqr`.
- Core library desugaring, direct Guava pin, and test-only Bouncy Castle pin are
  configured as described above.
- Release build guard and existing signing setup are unchanged.
- No lint baseline/suppression file was added.

## 10. Tests and verification actually run

All commands were run in the remediation worktree with Java 21, Gradle 9.3.1,
Android build-tools 36.0.0, and Robolectric offline dependencies.

| Check | Result |
| --- | --- |
| `:app:testDebugUnitTest` | **Passed** — 64 tests, 11 suites, 0 failures, 0 errors, 0 skipped |
| `:app:lintRelease` | **Passed** — **0 errors**, 157 warnings |
| `:app:verifyReleaseGoogleServicesResources` | **Passed** — package/Web OAuth/generated client resource verified |
| `:app:assembleRelease` | **Passed** — signed release APK produced |
| `:app:bundleRelease` | **Passed** — signed release AAB produced |
| `apksigner verify --verbose --print-certs` | **Passed** — APK Signature Scheme v2 true, expected signer certificate |
| `zipalign -c -v 4` | **Passed** — verification successful |
| `keytool -printcert -jarfile` / `jarsigner -verify` on AAB | **Passed** — same certificate; jar verified |
| `aapt2 dump badging` | **Passed** — package/version/minSdk/targetSdk/permissions confirmed; not debuggable |
| OSV `querybatch` | **0 findings** for 184 release coordinates and 230 unit-test coordinates |

The 157 release Lint warnings are non-blocking style/freshness/resource notices:
44 `PluralsCandidate`, 40 `TypographyEllipsis`, 23 `GradleDependency`,
20 `UnusedResources`, 11 `NewerVersionAvailable`, 8 `UseKtx`,
5 `IconLauncherShape`, 3 `IconLocation`, 1 `AndroidGradlePluginVersion`,
1 `AppBundleLocaleChanges`, and 1 `DiscouragedApi`. No error-level findings
remain.

New regression test file: `app/src/test/java/com/example/RemediationRegressionTest.kt`
(3 tests covering Base64 decode, Firestore PII redaction, and queue persistence
failure).

## 11. Final release artifacts and signing identity

| Artifact | Path | Size (bytes) | SHA-256 |
| --- | --- | ---: | --- |
| Signed APK | `app/build/outputs/apk/release/app-release.apk` | 7,077,776 | `C9C62DAA171095EFA152034D46B967210854CC1AE09F024D9A8A0FBE3D93ED38` |
| Signed AAB | `app/build/outputs/bundle/release/app-release.aab` | 11,811,268 | `82F8481C7417668FA598E41F20F1C3B7FE9BA01FF55A0832B27BDDEE5B3EFEAF` |

APK metadata:

- Package: `com.aistudio.sora.kxmzqr`
- Version: `1.0.3` (`versionCode` 4)
- `minSdk`: 24; `targetSdk`: 36; compile SDK: 36 (minor API level 1)
- Signer DN: `CN=SORA Release, OU=SORA Mobile, O=SORA, C=US`
- Key algorithm/size: RSA 2048-bit
- Certificate SHA-256: `aea447b21fd92ae896f091fb65c8c636d04d20b7670db21616f141f473e3fa7f`
- APK signature scheme: v2 true; v1/v3/v3.1/v4 false; one signer
- The APK is not debuggable. AAB signer certificate matches the same SHA-256
  and DN.

The certificate fingerprint matches the published v1.0.2 signing identity in
`docs/android/LIMITED-DISTRIBUTION.md`; the release keystore and signing
configuration were not replaced. These v1.0.3 artifacts were published on GitHub
and downloaded again from the release URL; the downloaded SHA-256 hashes match
the values above. The website manifest references the same APK URL and hash,
while the published v1.0.2 asset remains untouched.

## 12. Remaining external blockers and manual verification

1. **Limited Distribution package eligibility is unconfirmed.** The package
   `com.aistudio.sora.kxmzqr` has prior public v1.0.1/v1.0.2 releases and may be
   rejected as an existing package name. Do not change the application ID,
   regenerate the key, or claim another identity. Follow Console/support if
   rejected.
2. **Owner/account requirements are external:** Google Account, 2-Step
   Verification, Google Payments legal-name/address profile, contact
   verification, and any required adult account holder. Limited Distribution is
   free, allows up to 50 authorized devices at a time, and does not require
   government ID, but Google's Console is authoritative.
3. **Google Console actions have not been performed:** Limited Distribution
   package registration, ownership
   challenge (`adi-registration.properties` only if Console requests it), device
   authorization, and Play Protect review remain owner actions. If an
   ownership challenge is requested, remove its account-specific snippet
   afterward and never commit it.
4. **Real Android runtime testing is still required:** API 24/25 desugared
   behavior, API 26/current Android startup, R8 release smoke, Google Sign-In,
   live Firestore sync/offline recovery, account deletion, App Check, and
   AI/Ollama connectivity were not tested on a physical device or emulator with
   live services.
5. **Firebase Console verification remains external:** confirm App Check
   enforcement for Firestore/Auth/Firebase AI and confirm the deployed Firestore
   rules match `firestore.rules`. Do not weaken rules or enforcement to make
   testing easier.
6. **Advanced Protection block observed; Play Protect malware classification
   remains unconfirmed.** The owner screenshot shows *App blocked by Advanced
   Protection* on the install attempt, which is a device policy restriction, not
   proof of malware. Do not disable Advanced Protection/Play Protect or attempt
   evasion; use a test device where Advanced Protection is not enabled or
   distribute via Google Play for users who keep it enabled. If a genuine Play
   Protect warning/block appears elsewhere, capture its exact message and use
   the official appeal path.
7. **Published release state:** v1.0.3 is published on GitHub and the official
   website, with v1.0.2 retained as an older release. Google Limited
   Distribution registration and device validation remain unperformed and are
   not implied by GitHub/website publication.

## 13. Honest readiness verdict

- **Automated release hygiene: PASS for the published v1.0.3 release.** The
  release APK and AAB build successfully with the existing signing identity, v2
  signature and zipalign pass, release Lint has zero errors, all 64 unit tests
  pass, OSV scans of both resolved graphs have zero findings, production
  logging/R8 checks no longer expose PII, and the published GitHub assets were
  downloaded with matching hashes.
- **Limited Distribution readiness: NOT YET FULLY VERIFIED.** Package-name
  eligibility for the previously published application ID, Google Console
  registration and device authorization, real-device runtime behavior, Play
  Protect/Advanced Protection classification, and Firebase/App Check/rules
  production state are unresolved external checks. The published v1.0.3
  release is suitable for owner-controlled device testing and Console
  preparation, not for claiming Limited Distribution approval or production
  clearance.
