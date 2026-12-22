# SŌRA Android — Limited Distribution Readiness

Status as of **2026-12-22**. This document prepares the owner for Google's
Android Developer Console **Limited Distribution** flow. No Google account,
package registration, device authorization, Play Protect appeal, production
deployment, or new app release was performed while preparing it.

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
| Version being registered | `1.0.2` (`versionCode` 3) |
| Signing certificate SHA-256 | `aea447b21fd92ae896f091fb65c8c636d04d20b7670db21616f141f473e3fa7f` |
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

## 5. Artifact and signing verification

Published v1.0.2 artifact:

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

**Android 7.0/7.1 caveat:** the v1.0.2 source currently declares `minSdk 24` but
uses `java.time` and `java.util.Base64` APIs that require API 26 unless core
library desugaring is enabled. Lint reports this as 30 `NewApi` errors. The
v1.0.2 APK should therefore be treated as **not validated for Android 7.x**;
prefer Android 8.0+ for testing and distribution until a fixed release is
built. See sections 10 and 12.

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

### 8.2 Subsequent Google Play Protect message

The exact text and screenshot of the later Play Protect message were not
available during this audit, so it cannot be definitively classified. Play
Protect can:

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
- `Log.d` and `Log.v` are stripped in release.

## 10. Dependency and vulnerability audit

A runtime classpath of **242 Maven coordinates** was checked against the OSV
database on 2026-12-22.

**Confirmed advisory:**

- `com.google.guava:guava:33.6.0-android` (transitive dependency)
- `GHSA-xxph-c9ww-hj94` / `CVE-2026-102554`
- Medium severity (CVSS 3.1 5.9): Java native deserialization of
  `CompactHashMap`/`CompactHashSet`/`MapMakerInternalMap` can trigger
  uncontrolled memory allocation.
- Fixed in `33.7.2-android`.
- SŌRA does not appear to use Java `ObjectInputStream`/native serialization for
  untrusted data, so no reachable exploit path was identified in this audit.
  This is not proof of non-exploitability; upgrade Guava in the next release and
  re-run the dependency scan.

**Outdated direct dependencies (not upgraded in this task):** lint reports newer
stable versions for several libraries, including AGP 9.5.3, core-ktx 1.20.0,
lifecycle 2.11.1, activity-compose 1.13.1, Compose BOM 2026.12.00, navigation
2.10.2, DataStore 1.3.0, Firebase BOM 35.3.0, Credentials 1.6.0, Google ID
1.2.1, and Kotlin 2.5.0. These were not changed because the published v1.0.2
artifact must remain byte-identical to the registered release; upgrades belong
in a separately versioned, approved release.

**Low-risk privacy observation:** `FirestoreErrorHandler` logs a JSON object
containing the current user's UID, email, and provider information at `Log.e`.
Release builds strip `Log.d`/`Log.v` but not `Log.e`. Modern Android does not
normally expose other apps' logs without privileged access, but bug reports and
USB debugging can capture them. Remove user email/UID from release logs in the
next maintenance release.

## 11. Checks run and actual results

| Check | Result |
| --- | --- |
| `:app:testDebugUnitTest` | **Passed** — 61 tests, 0 failures/errors across 10 suites |
| `:app:verifyReleaseGoogleServicesResources` | **Passed** — package match and Web OAuth client present |
| `:app:assembleRelease` / `:app:bundleRelease` (earlier v1.0.2 build) | **Passed** |
| `:app:lintRelease` | **Failed** — 30 errors, 163 warnings (details below) |
| `apksigner verify --verbose --print-certs` | **Passed** — v2 signature, expected certificate |
| `zipalign -c -v 4` | **Passed** |
| APK badging | Package/version/SDK/permissions confirmed |
| Local APK vs published v1.0.2 SHA-256 | **Match** |
| OSV dependency scan (242 coordinates) | 1 advisory found (Guava, see section 10) |
| Real Android device / emulator UI test | **Not performed** |
| Google Sign-In / live Firestore / App Check runtime test | **Not performed** |
| Android Developer Console registration / device authorization | **Not performed** |
| Play Protect appeal / classification | **Not performed** |

Lint detail:

- **30 errors** are all `NewApi` findings caused by using API 26 Java APIs with
  `minSdk 24`:
  - `SecurityManager.kt` — `java.util.Base64` fallback (2 errors).
  - `StudyAnalyticsEngine.kt` — `java.time` date/time APIs (28 errors).
- **163 warnings**, including 44 `PluralsCandidate`, 40 `TypographyEllipsis`,
  23 `GradleDependency`, 21 `UnusedResources`, 9 `NewerVersionAvailable`, and
  smaller counts for other checks.
- The release build does not enable core library desugaring. This is a real
  compatibility risk on Android 7.0/7.1, not merely a style warning.

## 12. Known issues and boundaries

1. **Package eligibility is unconfirmed** because the package has been
   published before. Limited Distribution may reject it as an existing package.
2. **Android 7.0/7.1 compatibility is not validated** and lint indicates a
   likely runtime failure due to missing `java.time`/`java.util.Base64` APIs.
3. **Play Protect classification is unconfirmed** without the exact message or
   screenshot. Advanced Protection is a separate device restriction.
4. **App Check enforcement and deployed Firestore rules are unverified.**
5. **No real-device, Google Sign-In, live Firestore, or R8 runtime test was
   performed** for v1.0.2.
6. **One transitive Guava advisory** remains in the published dependency graph;
   no reachable SŌRA code path was identified, but an upgrade is recommended.
7. **PII appears in release `Log.e` output** in the Firestore error path.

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
7. Verify the published APK hash before installing. Test on Android 8.0+ until
   the Android 7.x compatibility issue is fixed.
8. Test install, update, Google Sign-In, live Firestore sync, App Check,
   account deletion, and restart/offline behavior on the authorized device.
9. Capture the exact Play Protect/Advanced Protection messages. Do not disable
   Play Protect, App Check, Firebase rules, or Advanced Protection. If Play
   Protect incorrectly flags the app, use the official appeal page in section 8.
10. In Firebase Console, confirm App Check enforcement for Firestore/Auth/
    Firebase AI and confirm the deployed Firestore rules match this repository.
11. For the next release, plan and approve:
    - Guava upgrade to `33.7.2-android` or later;
    - core library desugaring (or a documented `minSdk 26` decision) to fix the
      30 `NewApi` lint errors;
    - removal of PII from release `Log.e` output;
    - dependency updates and a fresh lint/test/release/signature audit;
    - a new `versionCode`/`versionName` before publishing.
12. Keep the existing release keystore and passwords backed up securely and
    offline. Never commit, upload, print, or share them.

## 14. Readiness verdict

- **Artifact and signing integrity: READY.** The published v1.0.2 APK is signed
  with the expected existing release certificate, passes v2 signature and
  zipalign verification, matches the published SHA-256, and is not debuggable.
- **Security posture: acceptable for Limited Distribution, with findings.** The
  app has minimal permissions, no obvious malicious behavior, restricted
  cleartext traffic, backup exclusions, App Check provider setup, deny-by-default
  Firestore rules, and R8 release hardening. The Guava advisory has no
  identified reachable path, but should be fixed in the next release; PII logging
  should also be removed.
- **Limited Distribution distribution: NOT YET FULLY READY.** The package-name
  eligibility restriction is a critical external unknown, Android 7.x
  compatibility is not validated, and Console registration, device
  authorization, Play Protect classification, App Check enforcement, and
  real-device runtime behavior remain owner actions. No registration, device
  authorization, appeal, deployment, or release was performed here.

The owner can use this document to attempt registration and device testing, but
must not claim that Limited Distribution registration or Play Protect clearance
is complete until the Console and device evidence confirms it.
