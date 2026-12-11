# AUTONOMOUS_AUDIT_REPORT

Date: 2026-12-11
Repository: `senju-isthebest/S-RA`
Worktree (only workspace modified): `D:\downloads\S-RA-main\S-RA-main\.sora-git-worktree`
Base folder: `D:\downloads\S-RA-main\S-RA-main` (not modified)

## Scope / constraints honored
- No secrets, tokens, keys, keystores, passwords, or private credentials added to git, logs, or this report.
- No destructive production/data operations run. No Firebase rules deployed. No Cloudflare deployment triggered. No production config changed.
- No Android identity/signing/Firebase/Electron security weakened. No unrelated dependency/Gradle/SDK upgrades.
- No real user data deleted/modified. No unrelated personal phone data accessed.
- Existing unrelated/untracked files were not committed (`app/google-services.json`, `artifacts/` remain untracked outside this report's scope).

## Executive summary
- **Conditionally ready (tested scope).** The production website (`https://sorahub.pages.dev`) is reachable, serves the SORA SPA, and its published download manifest points to the expected v1.0.0 Android APK asset. The exact production APK artifact (same URL/hash as manifest) was downloaded on a real Android device, verified, installed, launched, and showed no crash in unauthenticated smoke tests.
- **Not fully verified:** real authenticated Google sign-in, real Firestore cloud sync read/write on production, Cloudflare dashboard/deployment metadata (no auth), Firestore emulator rules execution (Firebase CLI unavailable), and full in-app UI flows requiring touch input (ADB input injection denied on device).
- The previously reported `Firestore list HTTP 403` remains **unreproduced/unconfirmed** in this session (no safe authenticated production credentials/test account used). The earlier named-DB config mismatch in `web/.env.example` is fixed in source; the live production JS bundle already contains the expected named DB/project ID and does not contain `sora-db`.

## Branch / baseline
- Worktree branch: `codex/audit-firestore-sync-repair` tracking `origin/codex/audit-firestore-sync-repair`.
- HEAD before this report update: `af7a133 fix(web): align Firestore database config with named SORA DB`.
- Prior commits on branch: `af7a133`, `2af22c2`, `1f74d67`, `5515f13`.
- Worktree was clean before this report update.

## Confirmed root causes (evidence-backed)
1. **Web env example Firestore DB mismatch (source/config example only; fixed).**
   - Evidence: `firebase.json` targets named DB `ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041`; Android resource uses same named DB (`app/src/main/res/values/firebase_applet_config.xml`); `web/src/sync/firebaseBridge.ts` defaults to same named DB when env unset.
   - Before fix: `web/.env.example` had `VITE_FIREBASE_DATABASE_ID=sora-db`.
   - Fix in `af7a133`: changed to `ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041` and added `web/tests/firebaseEnv.test.ts`.

## Hypotheses (not proven)
- The reported production `Signed in; cloud sync is unavailable: Firestore list HTTP 403` may have been caused by a deployed environment using the wrong Firestore database ID (`sora-db`) or other env mismatch. This is plausible but **not confirmed** because deployed Cloudflare env values and live authenticated sync were not inspected/exercised.
- Other possible causes (unverified): Firestore rules not deployed to the named DB for the active project, Firebase project/auth audience mismatch in deployed env, signed-in UID/path mismatch, or missing owner/auth state. No evidence gathered to confirm/deny.

## Changes made
- `web/.env.example` - corrected Firestore DB ID to named SORA DB.
- `web/tests/firebaseEnv.test.ts` - regression test for default named DB.
- `AUTONOMOUS_AUDIT_REPORT.md` - audit evidence/report.

No source/runtime code changes were made in this 2026-12-11 session; this session performed validation and report update.

## Production website (live checks)
- URL tested: `https://sorahub.pages.dev` (HTTP 200).
- SPA routes checked: `/` (200), `/login` (200), `/app` (200) all returned SORA app shell (`<title>SORA - AI Learning Platform</title>`, root div present).
- Live asset observed: `/assets/index-C2xtkdyu.js` (HTTP 200).
- Live JS string checks (evidence): contains `ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041` = PRESENT; contains `gen-lang-client-0278283048` = PRESENT; contains `sora-db` = ABSENT.
- `https://sorahub.pages.dev/releases/latest.json` (HTTP 200) reports Android artifact `app-release.apk`, URL `https://github.com/senju-isthebest/S-RA/releases/download/v1.0.0/app-release.apk`, size 7027954 bytes, SHA-256 `F6D7D569A2BAB1A3DD1D99463C732F18C4E0ECC642AF8B4DA644B3DEC0877869`.
- Older site `https://s-ra.pages.dev` also returned 200 with similar title during probe; it was **not modified** and not used for APK testing. Production validation used `sorahub.pages.dev` only.
- Blocked/unverified: Cloudflare Pages dashboard settings/deployment metadata (no auth), full browser-click E2E on desktop/mobile browser automation beyond HTTP/UI evidence, authenticated web login/sync on production.

## Actual website APK download (real device)
- Device: Xiaomi 25080RABDG (model), manufacturer Xiaomi, device codename `lapis`, Android 17 (SDK 37), build fingerprint `Redmi/lapis_global/lapis:17/CP2A.260605.016/OS4.0.11.0.XPPMIXM:user/release-keys`.
- ADB: `D:\OpenCode Tools\Android-Device-Testing\platform-tools\adb.exe` (version 1.0.41 / 37.0.3-16887417), device `cmyx5h4tbmr8yh8h` authorized.
- Website flow performed on phone: opened `https://sorahub.pages.dev/#downloads` in Chrome via ADB intent (page loaded; UI dump confirmed `sorahub.pages.dev/#downloads`). Direct DOM tap via ADB input was blocked by device (`INJECT_EVENTS` permission denied). The exact configured download URL from the production manifest/site target (`https://github.com/senju-isthebest/S-RA/releases/download/v1.0.0/app-release.apk`) was opened on the phone's Chrome. Chrome displayed "File might be harmful / Download anyway"; user manually confirmed "Download anyway".
- Download result (phone): `/sdcard/Download/app-release.apk` (7027954 bytes, 2026-12-11 14:07 device time).
- Pulled copy (for verification only, not installed as substitute): `C:\Users\owais\AppData\Local\Temp\opencode\sora-production-apk-test\app-release.apk`.
- Hash/size: SHA-256 `F6D7D569A2BAB1A3DD1D99463C732F18C4E0ECC642AF8B4DA644B3DEC0877869`, 7027954 bytes. Matches production manifest and GitHub release asset headers (HEAD content-length 7027954, `application/vnd.android.package-archive`).
- APK validity: ZIP magic `PK` = true. `aapt2 dump badging` confirms Android APK package.

## Production APK installation (exact downloaded file)
- Installed artifact: the same downloaded `app-release.apk` pulled from phone download location.
- Install command result: `adb install -r -d ... Success`.
- Package: `com.aistudio.sora.kxmzqr`.
- Version: `versionName=1.0`, `versionCode=1`, minSdk 24, targetSdk 36, compileSdk 36.
- Signature (apksigner): verified. v2 APK signature scheme true; v1/v3/v3.1/v4 false as reported. 1 signer: `CN=SORA Release, OU=SORA Mobile, O=SORA, C=US` (certificate digests recorded by apksigner; no private material exposed).
- Device package state: firstInstallTime/lastUpdateTime 2026-12-11 14:13:24 (device local), installerPackageName null (ADB install). No signature/install compatibility error reported.

## Real-device tests (pass/fail/blocked)
| Test | Result | Evidence |
|---|---|---|
| ADB device detection/authorization | PASS | `adb devices -l` shows `cmyx5h4tbmr8yh8h device ... model:25080RABDG` |
| Production website reachable | PASS | `https://sorahub.pages.dev` HTTP 200 |
| Production manifest/download URL | PASS | `/releases/latest.json` points to v1.0.0 GitHub APK asset with matching hash/size |
| Phone opened production downloads page | PASS | Chrome opened `sorahub.pages.dev/#downloads`; UI dump contained page URL |
| Phone downloaded APK via configured production URL | PASS (manual confirm) | User tapped "Download anyway" on Chrome warning; file appeared in `/sdcard/Download/app-release.apk` |
| Downloaded APK hash/size/integrity | PASS | SHA-256/size match manifest; PK/APK valid; apksigner verified |
| Install exact downloaded APK | PASS | `adb install -r -d` Success |
| Cold launch | PASS | `am start -W` LaunchState COLD, TotalTime 629ms, activity resumed |
| Sign-in screen/UI render | PASS (visual smoke) | UI dump/screenshot showed SORA sign-in screen, Google sign-in button, EN/AR language controls |
| Crash check after launch | PASS (no crash observed) | No FATAL EXCEPTION/AndroidRuntime for package in logcat; process alive |
| Background/foreground/resume | PASS (limited) | Home then relaunch returned to resumed MainActivity |
| Permissions review | PASS (limited) | Only network/biometric/local-network permissions requested; expected ones granted |
| Authenticated Google sign-in | BLOCKED | Requires manual user credentials/interaction; not performed |
| Firestore sync read/write on real account | BLOCKED | Requires authenticated safe test account and would touch cloud data; not performed |
| Full in-app UI navigation by automation | BLOCKED | Device denies ADB input injection (`INJECT_EVENTS`); no scrcpy remote-control validation completed |
| Firestore rules emulator tests | BLOCKED | Firebase CLI/emulator not installed in environment |
| Cloudflare dashboard config/deploy metadata | BLOCKED | No Cloudflare auth |

## Firebase and Firestore
- Source/config alignment observed: `firebase.json` named DB `ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041`; Android resource same; web default same; `web/.env.example` fixed to same; live production JS contains same named DB and project `gen-lang-client-0278283048`, and not `sora-db`.
- Rules review (static): `firestore.rules` default deny; owner-only list/get/create/update/delete for user subcollections including `books/pages/chapters/glossary`, `notes`, `exams`, `preferences`; owner-claim profile read/list exception limited to user profile doc as coded.
- Runtime auth/sync: not verified with real sign-in. No 403 reproduced in this unauthenticated session.

## Security review
- No secrets committed or exposed. No tokens printed.
- No Firestore rules weakened. No production deploy/rules publish performed.
- Downloaded APK signature verified (v2) and hash matched official manifest.
- Android permissions are limited (network/biometric/local network); no SMS/contacts/storage/media/location overreach observed in dumpsys.
- Residual risk: production cloud sync/auth still unverified on real account; Chrome reported "File might be harmful" during download (expected for externally downloaded APK / user-confirmed).

## Test results (commands/outcomes)
- `web` tests/typecheck/build: previously passed in this repair line (see `af7a133` session; 4 files/26 tests, typecheck pass, build pass with chunk-size warning). Not rerun in this report-only session.
- ADB/device: `adb version` OK; `adb devices -l` showed authorized device; device props read OK.
- Web probes: PowerShell `Invoke-WebRequest` to `sorahub.pages.dev`, `/login`, `/app`, `/releases/latest.json`, and JS asset -> HTTP 200.
- APK verification: `Get-FileHash` SHA-256 matched; `aapt2 dump badging` OK; `apksigner verify --print-certs --verbose` -> Verifies.
- Install/launch: `adb install -r -d` -> Success; `adb shell am start -W` -> COLD launch Success; `dumpsys package`/`dumpsys activity`/`logcat` checks completed.

## Remaining blockers
- Manual Google sign-in and safe authenticated Firestore sync test on production.
- ADB touch input injection denied on this Xiaomi device; full UI flow automation blocked without alternative control method.
- Cloudflare dashboard/deploy metadata requires authenticated access.
- Firebase CLI/emulator unavailable locally for `firestore.test.js` rules test.
- Cannot prove/disprove production 403 without reproducing on authenticated production environment.

## Production readiness
**Conditionally ready (tested scope only).** Not declared fully production-ready because authenticated cloud sync, full UI interaction, and Cloudflare/Firebase deployment metadata were not fully verified.

## Recommended next owner action
1. On the connected phone, manually sign in with a safe test account in the installed SORA app and confirm cloud sync (books/notes/exams/preferences) succeeds; if 403 appears, capture sanitized on-screen error and timestamp.
2. Confirm Cloudflare Pages production env vars for `sorahub.pages.dev` match Firebase project `gen-lang-client-0278283048` and named DB `ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041` (no secret values shared).
3. Run Firestore rules emulator tests in an environment with Firebase CLI / Java: `npx firebase emulators:exec --only firestore "node --test firestore.test.js"`.
4. If authenticated sync still fails, inspect deployed Firestore rules on the named DB and auth token/project alignment using owner credentials (without exposing secrets).
## 2026-12-11 Real-device UI/functional continuation (blocked)

### Environment / control constraints
- ADB remained authorized for diagnostics (`cmyx5h4tbmr8yh8h`, Xiaomi 25080RABDG, Android 17).
- ADB touch input injection is denied on this device (`adb shell input tap/swipe` -> `SecurityException: Injecting input events requires the caller ... to have the INJECT_EVENTS permission`), so remote UI navigation/clicking was not possible via ADB.
- `scrcpy.exe` process is present/running on PC (`D:\OpenCode Tools\Android-Device-Testing\scrcpy\scrcpy.exe`), but no programmatic control channel was available from this shell session; RustDesk phone UI cannot be directly driven by terminal commands. Manual on-device interaction is required for UI flows.
- No RustDesk/mobile-control service was installed or changed.

### Safe test PDF prepared (no personal files used)
- Created harmless self-authored test PDF locally: `SORA_QA_Test_Document.pdf` (988 bytes, SHA-256 `07CDA7848C5D9843242045A9DAB59629AE75D70A09304B53870FC9196A692757`, content: "SORA QA Test Document / Photosynthesis basics").
- Copied to device Downloads for possible manual import: `/sdcard/Download/SORA_QA_Test_Document.pdf` (988 bytes, device timestamp 2026-12-11 14:30). No existing personal files were opened/modified/deleted.

### Installed production app UI inspection (actual downloaded APK)
- Relaunched installed production app (`com.aistudio.sora.kxmzqr/com.example.MainActivity`) and captured UI dump/screenshot.
- Visible screen: SORA sign-in/landing screen with logo, EN/AR language controls, feature cards, and "Sign in with Google" button.
- Blocking message shown in UI: **"Google Sign-In configuration missing: default_web_client_id not found"**.
- Source evidence for this message: `app/src/main/res/values/strings.xml` (`auth_err_missing_client`) and `app/src/main/java/com/example/core/AuthHelper.kt` (`configuredGoogleWebClientId()` reads `default_web_client_id`; sign-in aborts with missing-client error when absent).
- Logcat included package credential/config warnings (`App-specific configuration not found for packageName: com.aistudio.sora.kxmzqr ...`) and no crash. No credentials/tokens captured.

### Requested functional tests status
| Test | Result | Evidence |
|---|---|---|
| Open installed SORA app and inspect visible screens/navigation | PARTIAL PASS | Sign-in screen inspected via UI dump/screenshot; deeper navigation blocked by sign-in/config state |
| Sign in with existing safe test account (no credentials in chat/logs) | BLOCKED | App reports missing `default_web_client_id`; no safe credentials available in environment; cannot proceed without manual owner action and valid app config |
| Obtain harmless test PDF | PASS | Created self-authored `SORA_QA_Test_Document.pdf` (988 B, SHA-256 recorded) and placed on device Downloads |
| Import PDF through real app UI/file picker | BLOCKED | Cannot navigate past sign-in due to missing Google sign-in config; ADB input injection denied; no terminal-controllable phone UI channel |
| Verify extraction/pages/text readability | NOT TESTED | Blocked by import/sign-in |
| Test summarization/flashcards/quiz/notes/study tools | NOT TESTED | Blocked by sign-in/import |
| Persistence after reopen | NOT TESTED | No document imported |
| Cloud sync write/read/restart verification | BLOCKED | No authenticated session; unsafe to touch real cloud data; app sign-in config missing |
| Export/download created test content | NOT TESTED | No test content created in app |
| Logs inspected (sanitized) | PASS | logcat reviewed for package/auth/crash signals; no secrets recorded |

### Root-cause evidence (current blocker)
- **Confirmed app-side blocker for this installed production build:** missing `default_web_client_id` resource prevents Google sign-in (`AuthHelper.kt` returns missing-client error). This blocks all authenticated in-app flows (import/study/sync) in this build state.
- **Not confirmed as Firestore 403 cause.** Firestore 403 was not reproduced because authenticated cloud sync could not be reached.
- Prior 403 hypothesis remains unproven: web/prod config DB mismatch was plausible and fixed in source example; live prod web JS contains expected named DB/project and not `sora-db`.

### Production readiness (updated)
**Not ready for full authenticated mobile QA sign-off (blocked).** Production APK install/launch and unauthenticated sign-in screen pass, but Google sign-in is blocked in the installed production build by missing `default_web_client_id`, preventing PDF import, study features, and cloud sync verification on device.
