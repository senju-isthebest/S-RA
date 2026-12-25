# SORA Android v1.0.4 — Google Sign-In Resource Fix

Status date: **2026-12-25**

This report records the **v1.0.4 (`versionCode` 5)** hotfix release for the
Google Sign-In failure observed in v1.0.3. The application ID remains
`com.aistudio.sora.kxmzqr`, the existing release signing identity is unchanged,
the Firebase project is unchanged, and the v1.0.2/v1.0.3 published artifacts
were not modified, replaced, or re-uploaded.

**Release status:** built, verified, and published on 2026-12-25 as
[`v1.0.4`](https://github.com/senju-isthebest/S-RA/releases/tag/v1.0.4). The
official website `https://sorahub.pages.dev/` advertises Android 1.0.4. No real
Android device Sign-In test was possible in this environment; see the
verification boundary below.

## 1. Root cause

On a physical device running the published v1.0.3 APK (`versionCode` 4), tapping
**Sign in with Google** displayed:

> Google Sign-In configuration missing: default_web_client_id not found

`AuthHelper.kt` resolves the Google Services-generated OAuth client string with:

```kotlin
context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
```

Release builds enable R8 code and resource shrinking (`isMinifyEnabled = true`,
`isShrinkResources = true`). Because `default_web_client_id` was not referenced
directly from code/resources, AAPT2/resource shrinking treated it as unused and
removed it from the packaged v1.0.3 APK.

The existing `:app:verifyReleaseGoogleServicesResources` check inspected the
pre-shrink generated `values.xml` and reported the string present. Inspecting
the published v1.0.3 APK with `aapt2 dump resources` confirmed the packaged APK
was missing `string/default_web_client_id`, explaining the device failure.

## 2. Fix

Added `app/src/main/res/raw/keep.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools"
    tools:keep="@string/default_web_client_id" />
```

This tells the Android resource shrinker to always retain the generated string.
No application ID, signing key, Firebase configuration, permissions, SDK level,
or security hardening was changed. `versionCode` was increased from 4 to **5**
and `versionName` from `1.0.3` to **`1.0.4`** so v1.0.4 installs as an update
over v1.0.3 while preserving app data.

## 3. Verification

- `aapt2 dump resources` on the final signed v1.0.4 APK confirms
  `string/default_web_client_id` is present and non-empty (value redacted from
  this report). v1.0.3's APK did not contain this resource.
- `:app:testDebugUnitTest`: **64 tests, 11 suites, 0 failures/errors/skipped**.
- `:app:lintRelease`: **0 errors**, 157 non-blocking warnings.
- `:app:verifyReleaseGoogleServicesResources`: passed.
- `:app:assembleRelease` / `:app:bundleRelease`: passed.
- OSV `querybatch`: **0 findings** for 184 `releaseRuntimeClasspath` coordinates
  and 230 `debugUnitTestRuntimeClasspath` coordinates.
- APK badging: package `com.aistudio.sora.kxmzqr`, version `1.0.4`
  (`versionCode` 5), `minSdk 24`, `targetSdk 36`, not debuggable, permissions
  unchanged.
- Signing identity preserved: DN
  `CN=SORA Release, OU=SORA Mobile, O=SORA, C=US`, RSA 2048-bit, certificate
  SHA-256
  `aea447b21fd92ae896f091fb65c8c636d04d20b7670db21616f141f473e3fa7f`;
  APK Signature Scheme v2 verified; `zipalign -c -v 4` passed; AAB
  `jarsigner -verify` reports `jar verified` with the same certificate.

## 4. Release artifacts

| Asset | Size (bytes) | SHA-256 | Published URL |
| --- | ---: | --- | --- |
| `app-release.apk` | 7,077,904 | `280454AAC6AFEF6570AD27AD89D10F74A68CF642F0F152EDE3444A71C08910D0` | `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.4/app-release.apk` |
| `app-release.aab` | 11,811,366 | `B3ABCF12555B909CBF5750493A1810282A3CC887235C291CD0C2283DFAA36CBC` | `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.4/app-release.aab` |
| `SHA256SUMS.txt` | — | Checksums for both assets | `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.4/SHA256SUMS.txt` |

The published assets were downloaded again from GitHub and their SHA-256 hashes
and sizes matched the local build. The v1.0.3 release remains published but is
superseded because of this regression; v1.0.2 remains unchanged as an older
release.

## 5. Verification boundary

- The root-cause defect (missing packaged `default_web_client_id` string) is
  fixed and verified directly in the final signed APK.
- The interactive Google Sign-In flow, Firebase Authentication, and Firestore
  sync were not re-tested on a physical Android device in this environment.
- Advanced Protection / Play Protect device policy behavior is unchanged; if a
  device blocks sideloaded APKs at the OS policy level, that is separate from
  this app resource bug.
- Google Developer Console / Limited Distribution registration was not
  performed.
