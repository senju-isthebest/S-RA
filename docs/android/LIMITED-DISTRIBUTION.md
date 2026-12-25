# SŌRA Android — Limited Distribution Readiness

Status as of **2026-12-25**. This document prepares the owner for Google's
Android Developer Console **Limited Distribution** flow. No Google account,
package registration, device authorization, Play Protect appeal, or Google
Console action was performed. The signed **v1.0.4 (`versionCode` 5)** release
was published on 2026-12-25 as the official GitHub release
([`v1.0.4`](https://github.com/senju-isthebest/S-RA/releases/tag/v1.0.4)) and
advertised by the official SŌRA website (`https://sorahub.pages.dev/`). It fixes
the v1.0.3 Google Sign-In resource-shrinking regression; v1.0.3 and v1.0.2
remain available as older releases. See
[`REMEDIATION-1.0.4.md`](REMEDIATION-1.0.4.md) and the v1.0.3
[`REMEDIATION-1.0.3.md`](REMEDIATION-1.0.3.md) for details.

Official references used:

- [Limited distribution guide](https://developer.android.com/developer-verification/guides/limited-distribution)
- [Register on Android Developer Console](https://developer.android.com/developer-verification/guides/android-developer-console)
- [Limited distribution accounts in Android Developer Console](https://support.google.com/android-developer-console/answer/17131204?hl=en)
- [Registering Android package names](https://support.google.com/android-developer-console/answer/16640821?hl=en)
- [Required information to create an account](https://support.google.com/android-developer-console/answer/16640818?hl=en)
- [Google Play Protect](https://support.google.com/googleplay/answer/2812853?hl=en)
- [Play Protect / app verification appeal](https://support.google.com/googleplay/android-developer/answer/2992033?hl=en)

## 1. What Limited Distribution is

Limited Distribution is a free Android Developer Console account type for
students, hobbyists, and other developers who distribute apps to a small number
of users outside Google Play. It can:

1. Register app package names.
2. Share those apps with up to **50 devices that end-users explicitly authorize
   at any one time**.

It is not a Google Play listing, does not remove Google Play Protect warnings,
and does not bypass Android security protections. Apps can still be sideloaded,
but the user experience depends on the developer-verification and device
authorization path.

Android developer verification protections went live for users in **Brazil,
Indonesia, Singapore, and Thailand on September 30, 2026**, and are scheduled to
expand gradually to all app installations on certified Android devices in
**2027**. Installation sources are not limited to Google Play; third-party
stores and direct APK downloads are included.

## 2. Account and identity requirements

The official Limited Distribution requirements are:

- A Google Account.
- **2-Step Verification enabled** on that Google Account.
- A linked **Google Payments profile**, used to provide and manage the legal
  name and address.
- A contact email address that Google can use to reach the owner.
- For a personal developer account, the Console also asks for a developer name,
  legal name, legal address, preferred locale, and a verified contact email and
  phone number.
- Limited Distribution has **no government-ID verification** and **no fee**.

Do not falsify age, identity, address, payment-profile, or account information.
If Google requires an adult account holder, guardian, or other information the
current owner cannot truthfully provide, **stop and let the eligible adult/owner
complete the flow**. Do not create a new identity to work around the
requirement.

## 3. Critical package-name eligibility risk

The Limited Distribution help page states:

> You can only register new package names that have never been seen before on
> Android. If you attempt to register a package name that already exists on
> Android, you will receive an error and will not be able to register it.

SŌRA uses the application ID **`com.aistudio.sora.kxmzqr`**, which has already
been published as v1.0.1 and v1.0.2 APKs. It is therefore **not confirmed to
qualify as a "new" package name** for a Limited Distribution account. The
Console's decision is the source of truth and cannot be determined from this
repository.

- Do **not** change the application ID to work around an eligibility error.
- Do **not** claim ownership of a package or signing key that is not yours.
- If the Console rejects the package as existing/ineligible, stop and use
  Google's support/appeal path or evaluate a full-distribution account. A full
  distribution account may have a fee and additional verification; it is not
  authorized by this document.
- The official package-registration help also describes an ownership-proof flow
  for existing package names. If the Console offers that flow, follow the exact
  Console instructions (see section 4.3). The Limited Distribution restriction
  above still applies if the Console classifies the package as ineligible.

Requests to transfer package names from a Google Play account to a Limited
Distribution account are not supported. SŌRA is not distributed through Google
Play, so this specific transfer restriction should not apply, but the
"new package name" restriction still needs to be checked in the Console.

## 4. Package registration

### 4.1 Values to use

| Item | Value |
| --- | --- |
| Application ID / package name | `com.aistudio.sora.kxmzqr` |
| App name | SŌRA |
| Latest published version | `1.0.5` (`versionCode` 6), published on GitHub and the website |
| Previous published versions | `1.0.4` (`versionCode` 5, resource fix; superseded by app-state/error fix); `1.0.3` (`versionCode` 4, superseded due to Sign-In resource regression); `1.0.2` (`versionCode` 3), retained as older releases |
| Signing certificate SHA-256 | `aea447b21fd92ae896f091fb65c8c636d04d20b7670db21616f141f473e3fa7f` |
| Signing certificate SHA-1 (public) | `5ed292f16073947643fc3790da0481719ddb9a05` — must be registered in Firebase for Google Sign-In token issuance |
| Signing certificate DN | `CN=SORA Release, OU=SORA Mobile, O=SORA, C=US` |
| Key algorithm / size | RSA 2048-bit |
| APK signature scheme | APK Signature Scheme v2 |

The SHA-256 fingerprint is a **public** certificate fingerprint. The private
key, keystore, keystore password, key password, and any account-specific
registration snippet are **not** public. Never commit or share those.

### 4.2 Registration steps

1. Sign in to the [Android Developer Console](https://android.google.com/developerconsole/developers)
   with the owner's Google Account.
2. Complete the Limited Distribution account setup and identity details.
3. Open **Package names** and select **Register package name**.
4. Enter `com.aistudio.sora.kxmzqr` and a friendly name such as `SŌRA Android`.
5. Add the signing key using the SHA-256 fingerprint above.
6. Follow the Console's status messages. A new package normally moves to
   **In review** and then **Registered** after Google's checks; the owner
   receives an email when registration completes.
7. If the Console asks for ownership proof for an existing package, see 4.3.

Do not reuse, regenerate, or replace the release key for registration. The same
key must continue to sign every update so Android can verify updates.

### 4.3 Existing-package ownership challenge (only if Console requests it)

For an existing package name, the Console may require proof that the registrant
controls the private signing key:

1. In the Console's **Upload APK** ownership flow, copy the exact
   `adi-registration.properties` snippet shown for the account.
2. Put that file in the APK's `assets/` folder. For this repository the path
   would be `app/src/main/assets/adi-registration.properties`.
3. Build and sign a release APK with the existing `upload` key and the existing
   release signing configuration.
4. Upload that signed APK to the Console ownership flow.
5. Remove the account-specific snippet from the working tree after the upload
   unless the Console explicitly requires it to remain. Do not commit a
   registration snippet or any credential to a public branch.
6. Do not create a new key or use a different certificate for this challenge.

If the Console does not offer this flow for a Limited Distribution account, do
not attempt to work around it; use the Console/support path.

The signing identity above is unchanged. Use it for package registration and
for every update. Do not choose a different version only to affect registration:
the Console's package-name rules are the source of truth. The published v1.0.5
APK is the artifact to verify for testing and registration; Limited
Distribution registration itself has not been attempted.

## 5. Artifact and signing verification

### 5.1 Published v1.0.2 artifact (unchanged baseline)

- URL: `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.2/app-release.apk`
- Size: **7,011,566 bytes**
- SHA-256: `E149B9D353F90F7D21DBA9F1DB9BF74974CFCD41F9F36FA5635E12F42D98CEB7`
- Package: `com.aistudio.sora.kxmzqr`
- Version: `1.0.2` (`versionCode` 3)
- minSdk: 24 (Android 7.0)
- targetSdk / compileSdk: 36 / 36.1

Verification commands (Windows PowerShell, Android build-tools 36.0.0):

```powershell
Get-FileHash .\app-release.apk -Algorithm SHA256

& "$env:ANDROID_HOME\build-tools\36.0.0\apksigner.bat" `
  verify --verbose --print-certs .\app-release.apk

& "$env:ANDROID_HOME\build-tools\36.0.0\zipalign.exe" `
  -c -v 4 .\app-release.apk
```

Observed results:

- `apksigner verify`: **passes**.
- Signature scheme: **v2 true**; v1/v3/v3.1/v4 false.
- Signer certificate SHA-256 matches the value in 4.1.
- Certificate is the same release identity used for the prior published
  Android release.
- `zipalign -c -v 4`: passes.
- APK badging confirms the package, version, SDK levels, launcher activity, and
  permissions listed in section 9.
- The locally built APK matched the published v1.0.2 asset byte-for-byte
  (same SHA-256) before the lint investigation.
- The APK is not marked debuggable.

Never distribute an unsigned APK, a re-signed APK, or an APK whose SHA-256 does
not match the published release. A different signing key would break updates
and invalidate the registration.

### 5.2 Published v1.0.5 signed release (2026-12-25)

Built and verified on **2026-12-25** with the unchanged release signing
identity. It retains the v1.0.4 `default_web_client_id` resource fix
(`res/raw/keep.xml`; `aapt2 dump resources` confirms the string is present and
non-empty in the packaged APK) and fixes the app-side post-account-picker
behavior: `SoraApp` updates signed-in state immediately after successful
Firebase authentication, removes the silent automatic credential request, and
surfaces specific Credential Manager/Firebase Auth errors. The APK, AAB, and
`SHA256SUMS.txt` are attached to the official GitHub release
[`v1.0.5`](https://github.com/senju-isthebest/S-RA/releases/tag/v1.0.5), and the
website release manifest advertises the APK.

**Owner configuration prerequisite:** register release SHA-1
`5E:D2:92:F1:60:73:94:76:43:FC:37:90:DA:04:81:71:9D:DB:9A:05` in the existing
Firebase Android app and refresh `google-services.json`/the
`SORA_ANDROID_GOOGLE_SERVICES_JSON` secret. The supplied config's Android OAuth
client fingerprint did not match; report the mapping details in
[`REMEDIATION-1.0.5.md`](REMEDIATION-1.0.5.md). Do not change the signing key to
work around fingerprint registration.

- **APK path:** `app/build/outputs/apk/release/app-release.apk`
- **APK size:** **7,082,760 bytes**
- **APK SHA-256:** `E51A507D14798A42FF1C1E8DF5C0A7349E0D78F7501410D1AC8A565833CA0B3F`
- **Published APK URL:** `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.5/app-release.apk`
- **AAB path:** `app/build/outputs/bundle/release/app-release.aab`
- **AAB size:** **11,808,044 bytes**
- **AAB SHA-256:** `A12FCF858FD5C1B1A137EB4B50ADD8D4EEA23784CF7F819F1BE1C7E41F0AE13B`
- **Published AAB URL:** `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.5/app-release.aab`
- **Package:** `com.aistudio.sora.kxmzqr`
- **Version:** `1.0.5` (`versionCode` 6)
- **minSdk / targetSdk / compileSdk:** 24 / 36 / 36.1
- **APK signing:** `apksigner verify` passes; APK Signature Scheme v2 is true
  (v1/v3/v3.1/v4 false); one signer; DN
  `CN=SORA Release, OU=SORA Mobile, O=SORA, C=US`; RSA 2048-bit; certificate
  SHA-256 `aea447b21fd92ae896f091fb65c8c636d04d20b7670db21616f141f473e3fa7f`;
  SHA-1 `5ed292f16073947643fc3790da0481719ddb9a05`.
- **AAB signing:** `jarsigner -verify` reports `jar verified` with the same
  release certificate.
- **Alignment/debug:** `zipalign -c -v 4` passes; APK is not debuggable.
- **Automated gates:** release Lint 0 errors / 157 non-blocking warnings;
  65 unit tests pass across 12 suites; OSV querybatch reports 0 findings for
  184 release coordinates and 230 unit-test coordinates.

The published v1.0.5 artifacts were downloaded from GitHub after publication and
their SHA-256 hashes matched the values above. The published v1.0.4 and v1.0.3
releases remain untouched as older, superseded releases (v1.0.4: 7,077,904
bytes, SHA-256
`280454AAC6AFEF6570AD27AD89D10F74A68CF642F0F152EDE3444A71C08910D0`;
v1.0.3: 7,077,776 bytes, SHA-256
`C9C62DAA171095EFA152034D46B967210854CC1AE09F024D9A8A0FBE3D93ED38`). The
published v1.0.2 artifact remains untouched. Never distribute an unsigned APK,
a re-signed APK, or an APK whose SHA-256 does not match the published release. A
different signing key would break updates and invalidate the registration.

## 6. Device authorization (up to 50 devices)

After the package is registered, devices must be authorized in the Android
Developer Console:

1. Open the **Devices** page.
2. Give the device a friendly name (for example, `Owner Pixel`). This name is
   only for account management and is not public.
3. Generate an authorization code on the physical device:
   - If the owner has the device, scan the QR code shown in the Console with
     that device.
   - If the owner does not have the device, share the Console-provided link with
     the person who has it. The link includes the developer name so the person
     can confirm they know and trust the developer. The person must confirm this
     before the device generates the code.
4. Enter the generated authorization code in the Console and select **Add
   device**.
5. Shared authorization links expire after **7 days**. If the code is not
   generated and entered in time, restart the process and share a new link.

There can be at most **50 authorized devices at one time**. Unauthorized devices
cannot install or receive updates for apps using the registered package names.
To free a slot, remove an existing device first. Removing a device cannot be
undone; re-authorizing is required to restore installs/updates.

Only authorize devices the owner actually controls or has explicit permission
to enroll. Do not enroll other people's devices without their informed consent.

## 7. Install and update instructions

1. Download the APK only from the official GitHub release URL in section 5.
2. Verify the SHA-256 locally before installing.
3. If Android asks which app may install unknown apps, grant that ability only
   to the file manager/browser being used, and only for this installation. This
   is normal sideloading; it is **not** permission to disable Play Protect.
4. Install or update normally. Updating from a prior SŌRA build requires the
   same application ID and signing certificate. Do not uninstall first unless
   the owner intentionally wants to erase local app data.
5. After Limited Distribution registration and device authorization, installs
   and updates are expected to work on authorized devices. Unauthorized devices
   are expected to be blocked from installing/updating the registered package.
6. Do not modify or re-sign the APK after download. Any modification changes the
   signature/hash and can break updates or trigger security warnings.

**Android 7.0/7.1 compatibility status:** the published v1.0.2 APK used
`java.time` and `java.util.Base64` APIs requiring API 26 unless desugared and
was treated as **not validated for Android 7.x**. The published v1.0.3 release
enables core library desugaring, replaces the `java.util.Base64` fallback with
pure Kotlin, preserves `minSdk = 24`, and clears all 30 `NewApi` Lint errors.
Runtime behavior on API 24/25 has **not** yet been confirmed on a physical
device or emulator; test Android 7.x before relying on it for distribution.
See sections 10 and 12.

## 8. Play Protect and Advanced Protection

### 8.1 `App blocked by Advanced Protection`

This is a **device-level Advanced Protection restriction** on installing apps
from outside an approved app store/source. It is not the same thing as a Play
Protect malware classification, and Limited Distribution registration does not
promise to remove it. Advanced Protection is a security feature; do not disable
Play Protect or other security protections to force an install. If the owner
intentionally enabled Advanced Protection, external APK installs may remain
blocked by design. Use a device/source permitted by the owner's security policy,
or follow Google's Advanced Protection guidance.

**Observed on 2026-12-23 (owner-supplied device screenshot):** attempting to
install the downloaded `app-release (1).apk` (7.08 MB, matching the published
v1.0.3 size) showed the Play Protect dialog **"App blocked by Advanced
Protection"** for **SŌRA**, with the text: *"Advanced Protection only allows
apps from Google Play and other app stores pre-installed on your phone."* This
is the device-level Advanced Protection restriction above, **not** a malware
classification of the APK. The APK's signature and SHA-256 are unchanged and
verified; no rebuild, re-sign, or version change will bypass this device policy.
Use an owner-controlled test device where Advanced Protection is not enabled
for sideload testing, or distribute through Google Play for users who keep
Advanced Protection enabled. Do not attempt to evade or disable the device
security policy.

### 8.2 Subsequent Google Play Protect message

The owner screenshot received on 2026-12-23 captured the **Advanced Protection**
block described in section 8.1, not a Play Protect malware scan or warning. No
separate Play Protect scan/harmful-app message is currently evidenced.
Play Protect can otherwise:

- prompt to scan an app installed from outside Google Play;
- send an unknown app to Google for code-level evaluation (if the user enabled
  improved harmful-app detection);
- show a warning about a potentially harmful or unwanted app;
- disable or remove an app it classifies as harmful.

A scan prompt or unknown-source warning is not proof of malware. A block/removal
message is a stronger classification and should be treated seriously. The source
and APK audit below found no obvious malicious behavior, but that is **not** a
Play Protect clearance and does not prove a false positive.

If the app is incorrectly flagged or blocked, use Google's official appeal:

1. Open the [Play Protect / app verification appeal page](https://support.google.com/googleplay/android-developer/answer/2992033?hl=en).
2. Select **File an appeal** and provide the exact message, app package name,
   version, APK SHA-256, signing certificate fingerprint, and a factual
   description of the app.
3. If the form requires Play Console access that the owner does not have, use
   the available Google Play Developer Support/Help Community path instead.
4. Do not promise that an appeal will remove a warning, and do not modify the
   app to evade detection. Do not disable Play Protect.

Capture the exact message text and a screenshot before changing anything on the
device. That evidence is needed to distinguish a scan prompt from a warning or a
block.

## 9. Security and privacy audit

### Manifest and permissions

The app source declares only:

- `android.permission.INTERNET`

The merged release manifest also contains permissions contributed by Firebase,
Google Play Services, and AndroidX Credential Manager:

- `ACCESS_NETWORK_STATE`
- `USE_BIOMETRIC`
- `USE_FINGERPRINT`
- `com.google.android.providers.gsf.permission.READ_GSERVICES`
- an app-scoped `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`

No camera, microphone, location, contacts, SMS, call log, broad storage, media,
accessibility, overlay, package-install, or device-admin permissions are
declared. File selection uses the system picker/document contracts.

### Exported components

- `com.example.MainActivity` is exported because it is the launcher activity.
  This is required for a normal app.
- The `FileProvider` is `exported="false"` and grants URI permissions only for
  cache exports and local book files.
- Firebase Auth's `GenericIdpActivity` and `RecaptchaActivity`, Google Play
  Services' revocation service, and AndroidX's `ProfileInstallReceiver` are
  library-provided components. `ProfileInstallReceiver` is protected by
  `android.permission.DUMP`. No custom exported service or receiver was found.

### Network security

- Cleartext traffic is disabled by default.
- Cleartext HTTP is allowed only for `localhost`, `127.0.0.1`, and `10.0.2.2`
  for local Ollama/emulator use.
- `EndpointValidator` rejects embedded credentials, query strings, fragments,
  metadata/loopback-abuse hosts, and cleartext HTTP to non-local hosts.
- Remote AI calls use HTTPS.

### Backup and local secrets

- `android:allowBackup="true"` is set, but both cloud backup and device transfer
  exclude DataStore preferences, `books`, `sync`, `exams`, and all shared
  preferences. This covers the app's local study data, sync queue/state, and
  credential/token preferences configured in the repository.
- Optional user-supplied AI keys are stored through `EncryptedSecretBox`, using
  AndroidKeyStore-backed AES-256-GCM when available. Failures return an empty
  value rather than persisting plaintext.
- Do not weaken the backup exclusions or App Check/Firestore rules to make
  testing easier.

### Firebase, Auth, and App Check

- `MainActivity` installs the App Check provider before Compose/ViewModel and
  Firebase usage.
- Release builds use the reCAPTCHA App Check provider. Debug builds use the
  debug provider only when `BuildConfig.DEBUG` is true.
- Release builds fail closed when `app/google-services.json` is missing, and
  `verifyReleaseGoogleServicesResources` checks the package name and Web OAuth
  client (`client_type` 3) before release resource generation.
- `google-services.json` is gitignored and was not committed. CI uses the
  `SORA_ANDROID_GOOGLE_SERVICES_JSON` repository secret and cleans it up.
- The local Firebase config was checked for a matching package and Web OAuth
  client without printing its contents.
- **Unverified:** whether App Check enforcement is enabled for Firestore, Auth,
  and Firebase AI in the Firebase console. The owner must confirm this; do not
  disable enforcement.

### Firestore rules

- The rules file starts with a deny-all catch-all.
- User data is scoped to `request.auth.uid` with per-collection ownership checks
  and field/shape validation.
- A privileged `request.auth.token.owner == true` claim can list/read user
  records; only a trusted backend can mint that claim.
- **Unverified:** whether the deployed Firestore rules exactly match
  `firestore.rules`. The owner must confirm the deployed rules; this audit did
  not deploy anything.

### Release hardening

- R8 minification and resource shrinking are enabled for release.
- Release is not debuggable.
- ProGuard/R8 rules preserve Firestore model classes, custom JSON classes,
  AndroidKeyStore helpers, and Firebase/Auth/App Check/Credential Manager
  classes.
- `Log.d` and `Log.v` are stripped in release; warning/error logs remain for
  diagnostics but were sanitized in v1.0.3 to omit UID, email, provider/tenant
  metadata, file/book names, raw exception messages, and raw Firestore paths.
  Firestore diagnostics now contain only error class, error code, operation
  type, and a redacted path shape.

## 10. Dependency and vulnerability audit

Final v1.0.3 RC dependency scan performed with OSV `querybatch` on
**2026-12-23**:

| Resolved graph | Coordinates scanned | Findings |
| --- | ---: | ---: |
| `releaseRuntimeClasspath` | 184 | **0** |
| `debugUnitTestRuntimeClasspath` | 230 | **0** |

**Resolved advisory (`GHSA-xxph-c9ww-hj94` / `CVE-2026-102554`):**

- Dependency path in v1.0.2: `firebase-firestore:27.1.0` /
  `firebase-bom:35.1.0` -> `io.grpc:grpc-*:1.84.0` ->
  `com.google.guava:guava:33.6.0-android`.
- Advisory: Java native deserialization of
  `CompactHashMap`/`CompactHashSet`/`MapMakerInternalMap` can trigger
  uncontrolled memory allocation. Fixed in `33.7.2-android`.
- v1.0.3 fix: direct `com.google.guava:guava:33.7.2-android` dependency;
  `dependencyInsight` confirms only `33.7.2-android` is selected by conflict
  resolution over the transitive `33.6.0-android`. No duplicate module versions
  remain in either final graph.
- Robolectric 4.16.1 transitively pulled `org.bouncycastle:bcprov-jdk18on:1.81`
  in the **unit-test runtime only** (OSV advisories at 1.81). v1.0.3 pins
  `bcprov-jdk18on:1.85` as `testImplementation`; it is absent from
  `releaseRuntimeClasspath` and from the signed APK/AAB.
- OSV results are point-in-time evidence, not a guarantee against future
  advisories.

**Outdated direct dependencies (not upgraded in this patch release):** release
Lint reports 23 `GradleDependency` and 11 `NewerVersionAvailable`/
`AndroidGradlePluginVersion` notices. Upgrading AGP, Compose BOM, Firebase BOM,
lifecycle, navigation, DataStore, Credentials, Google ID, or Kotlin was not
required for the advisories above and carries migration risk outside this
remediation; those notices remain non-blocking warnings.

**Privacy logging remediation:** the published v1.0.2 build logged a JSON object
containing UID, email, provider/tenant metadata, and raw paths at `Log.e` in
`FirestoreErrorHandler`; `AuthHelper`, `DocumentProcessor`, `CloudSyncManager`,
`SecurityManager`, `AppCheckHelper`, `SoraViewModel`, and the release Google
Services verifier also logged raw throwables or identifiers. All production
logging was audited and sanitized in v1.0.3 (see
[`REMEDIATION-1.0.3.md`](REMEDIATION-1.0.3.md) section 4). Release R8 stripping
of `Log.d`/`Log.v` is unchanged, and the final `mapping.txt`/`usage.txt` contain
no `android.util.Log` references.

**Published v1.0.2 boundary:** the published v1.0.2 APK remains untouched and
still contains the old transitive dependency graph and the old production
logging behavior. Do not describe v1.0.2 as remediated; the fixes apply to the
published v1.0.3 release.

## 11. Checks run and actual results

| Check | Result |
| --- | --- |
| `:app:testDebugUnitTest` | **Passed** — 64 tests, 11 suites, 0 failures/errors/skipped |
| `:app:lintRelease` | **Passed** — 0 errors, 157 non-blocking warnings |
| `:app:verifyReleaseGoogleServicesResources` | **Passed** — package match and Web OAuth client present |
| `:app:assembleRelease` / `:app:bundleRelease` | **Passed** — signed v1.0.3 APK and AAB built locally |
| `apksigner verify --verbose --print-certs` | **Passed** — v2 signature true; expected certificate |
| `zipalign -c -v 4` | **Passed** |
| APK badging | Package `com.aistudio.sora.kxmzqr`, version `1.0.3` (code 4), minSdk 24, targetSdk 36, minimal permissions, not debuggable |
| AAB `keytool -printcert -jarfile` / `jarsigner -verify` | **Passed** — same certificate; jar verified |
| OSV dependency scan (184 release / 230 test coordinates) | **0 findings** in each graph |
| Local APK vs published v1.0.2 SHA-256 (pre-remediation baseline) | **Match** — published v1.0.2 untouched |
| Real Android device / emulator UI test | **Not performed** |
| Google Sign-In / live Firestore / App Check runtime test | **Not performed** |
| Android Developer Console registration / device authorization | **Not performed** |
| Play Protect appeal / classification | **Not performed** |

Lint detail for v1.0.3:

- **0 errors.** The former 30 `NewApi` errors (28 from `java.time` in
  `StudyAnalyticsEngine.kt`, 2 from `java.util.Base64` in `SecurityManager.kt`)
  are eliminated while keeping `minSdk = 24`: core library desugaring
  (`desugar_jdk_libs:2.1.5`) is enabled and `SecurityManager` uses pure-Kotlin
  `Base64Codec.decode()`.
- **157 warnings** (non-blocking): 44 `PluralsCandidate`, 40
  `TypographyEllipsis`, 23 `GradleDependency`, 20 `UnusedResources`, 11
  `NewerVersionAvailable`, 8 `UseKtx`, 5 `IconLauncherShape`, 3 `IconLocation`,
  1 `AndroidGradlePluginVersion`, 1 `AppBundleLocaleChanges`, and 1
  `DiscouragedApi`.
- No lint baseline or broad suppression was added.

Unit-test detail: `RemediationRegressionTest` adds 3 tests covering pure-Kotlin
Base64 round-trip/tamper rejection, Firestore diagnostic PII/path redaction, and
sync queue persistence failure behavior.

Historical v1.0.2 baseline (pre-remediation, unchanged): 61 tests across 10
suites passed; lint failed with 30 `NewApi` errors and 163 warnings; the
242-coordinate OSV scan found the Guava `33.6.0-android` advisory. Those numbers
describe the published v1.0.2 baseline only.

## 12. Known issues and boundaries

1. **Package eligibility is unconfirmed** because the package has been
   published before. Limited Distribution may reject it as an existing package.
   This is the critical external risk and cannot be resolved from the
   repository.
2. **Android 7.0/7.1 runtime compatibility is not validated.** The published
   v1.0.3 release enables core desugaring and replaces `java.util.Base64` with
   pure Kotlin, with zero `NewApi` lint errors, but no API 24/25 device or
   emulator test has been performed.
3. **Advanced Protection block observed; Play Protect malware classification
   unconfirmed.** The owner screenshot confirms a device-level *App blocked by
   Advanced Protection* dialog, not a Play Protect malware classification.
   Advanced Protection is a separate device restriction and is not removed by
   rebuilding, re-signing, or Limited Distribution registration.
4. **App Check enforcement and deployed Firestore rules are unverified.**
5. **No real-device, Google Sign-In, live Firestore, or R8 runtime test was
   performed** for v1.0.5 (or earlier releases). v1.0.3's missing packaged
   `default_web_client_id` is fixed and verified in v1.0.4/v1.0.5 APK resources;
   v1.0.5 additionally fixes app-side state transition and error visibility.
6. **v1.0.5 is published on GitHub and the official website.** The release was
   published on 2026-12-25 with the signed APK, AAB, and checksums; no Google
   Developer Console, device authorization, or Play Protect action was
   performed.
7. **Firebase SHA-1 registration remains an owner action.** The supplied
   `google-services.json` Android OAuth client fingerprint did not match the
   release signing certificate SHA-1; Google Sign-In token issuance will fail
   until the owner registers the release SHA-1 and refreshes the config secret.
8. **Published v1.0.2 still has the old transitive Guava advisory and the old
   PII logging behavior.** Those are remediated in the published v1.0.5 release,
   which still requires device validation and (if pursued) Limited Distribution
   Console registration.

## 13. Manual owner actions

Complete these in order; stop if any step requires information or authority the
owner cannot truthfully provide.

1. Confirm the owner is eligible to hold the Google Account and payments profile.
   If Google requires an adult account holder/guardian, stop and let that person
   complete the flow.
2. Create the free Limited Distribution account in Android Developer Console:
   enable 2-Step Verification, link the Google Payments profile with accurate
   legal name/address, and verify the contact email/phone.
3. Attempt to register `com.aistudio.sora.kxmzqr` on the **Package names** page
   using certificate SHA-256
   `aea447b21fd92ae896f091fb65c8c636d04d20b7670db21616f141f473e3fa7f`.
4. If the Console says the package is existing/ineligible, **stop**. Do not
   change the application ID, do not claim a key that is not yours, and do not
   use a different signing key. Use Google's support/appeal path or evaluate a
   full-distribution account with the owner's approval.
5. If an ownership challenge is offered, follow section 4.3 exactly with the
   existing release key. Do not regenerate or replace the keystore.
6. After registration, authorize each test device on the **Devices** page using
   the QR/link flow. Keep the total at or below 50; remove old devices before
   adding new ones.
7. Register the release signing SHA-1
   `5E:D2:92:F1:60:73:94:76:43:FC:37:90:DA:04:81:71:9D:DB:9A:05` in the
   existing Firebase Android app, refresh `google-services.json`, and update the
   `SORA_ANDROID_GOOGLE_SERVICES_JSON` secret. Verify the intended APK hash
   before installing. Test the v1.0.5 release on physical/emulator Android
   7.0/7.1 (API 24/25), Android 8+, and a current Android device to validate
   desugared startup and R8 behavior; also run the existing Android 8+ coverage
   if API 24/25 hardware is unavailable.
8. Test install, update, Google Sign-In (including no-account-on-device),
   Firestore sync/offline queue recovery, account deletion with recent
   re-authentication, local Ollama/streaming tutor, Vision/OCR capture, and
   Arabic RTL layouts on the authorized device.
9. Capture the exact Play Protect/Advanced Protection messages. Do not disable
   Play Protect, App Check, Firebase rules, or Advanced Protection. If Play
   Protect incorrectly flags the app, use the official appeal page in section 8.
10. In Firebase Console, confirm App Check enforcement for Firestore/Auth/
    Firebase AI and confirm the deployed Firestore rules match this repository.
11. Validate the published v1.0.5 release on authorized devices and record the
    exact distributed artifact hashes in section 5.2; keep the
    v1.0.4/v1.0.3/v1.0.2 records as historical. Do not claim Limited Distribution
    registration until the Console and device checks pass.
12. Keep the existing release keystore and passwords backed up securely and
    offline. Never commit, upload, print, or share them.

## 14. Readiness verdict

- **Artifact and signing integrity: READY.** The published v1.0.2 APK remains
  unchanged and is signed with the expected existing release certificate. The
  published v1.0.5 APK/AAB are signed with the same unchanged certificate, pass
  v2/jarsigner and zipalign verification, are not debuggable, and their
  published GitHub asset hashes match the local build. The final APK includes
  `string/default_web_client_id` with the v1.0.4 keep rule; the superseded
  v1.0.3 APK did not.
- **Automated v1.0.5 release hygiene: PASS.** Zero release lint errors, 65 unit
  tests passing across 12 suites, signed APK/AAB builds successful, OSV
  querybatch zero findings on both resolved graphs, production logging sanitized
  to omit PII, R8 debug-log stripping verified, and the packaged Sign-In
  resource verified present.
- **Google Sign-In configuration: OWNER ACTION REQUIRED.** The supplied
  `google-services.json` Android OAuth client fingerprint does not match the
  release signing certificate SHA-1; register
  `5E:D2:92:F1:60:73:94:76:43:FC:37:90:DA:04:81:71:9D:DB:9A:05` in Firebase and
  refresh the config secret before expecting token issuance to succeed.
- **Security posture: substantially improved in v1.0.5; external checks
  pending.** The app has minimal permissions, restricted cleartext traffic,
  backup exclusions, App Check provider setup, deny-by-default Firestore rules,
  R8 release hardening, desugaring for API 24 compatibility, and the Guava
  advisory fixed in the release graph. However, live device/Console behavior
  remains unverified.
- **Limited Distribution distribution: NOT YET FULLY READY.** Package-name
  eligibility for the previously published application ID is a critical
  external unknown; Console registration, Firebase SHA-1 registration, device
  authorization, Play Protect/Advanced Protection classification, App Check
  enforcement, deployed Firestore rules, and real-device runtime behavior
  (including Android 7.x) remain owner actions. No Google Developer Console
  registration, device authorization, appeal, or Play Protect verification was
  performed; the v1.0.5 GitHub/website publication is complete.

The owner can use this document and the published v1.0.5 release for Console
preparation and owner-controlled device testing, but must not claim that
Limited Distribution registration or Play Protect clearance is complete until
Console and device evidence confirms it.
